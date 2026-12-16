import net from "node:net";
import { EventEmitter } from "node:events";

/** Source RCON packet types. */
export const PacketType = {
  AUTH: 3,
  AUTH_RESPONSE: 2,
  EXEC_COMMAND: 2,
  RESPONSE_VALUE: 0,
} as const;

export interface RconPacket {
  size: number;
  id: number;
  type: number;
  /** Body decoded as UTF-8. May be lossy if a character spans two packets. */
  body: string;
  /** Undecoded body bytes. */
  rawBody: Buffer;
  totalLength: number;
}

interface PendingAuth {
  id: number;
  resolve: () => void;
  reject: (error: Error) => void;
}

interface PendingCommand {
  terminatorId: number;
  chunks: Buffer[];
  idleTimer: NodeJS.Timeout | null;
  resolve: (response: string) => void;
  reject: (error: Error) => void;
}

/** Bounds for the size field. Responses are normally split around 4 KB. */
const MIN_PACKET_SIZE = 10;
const MAX_PACKET_SIZE = 1024 * 1024;

const AUTH_TIMEOUT_MS = 5_000;
const COMMAND_TIMEOUT_MS = 10_000;

/**
 * How long to wait for further packets before considering a response complete.
 * Only used while the server has not proven that it mirrors terminator packets.
 */
const RESPONSE_IDLE_MS = 500;

/**
 * Source RCON protocol client.
 *
 * Implements the binary TCP protocol described at:
 * https://developer.valvesoftware.com/wiki/Source_RCON_Protocol
 *
 * Packet structure:
 *   4 bytes – Packet size  (Int32LE, excludes this field itself)
 *   4 bytes – Request ID   (Int32LE)
 *   4 bytes – Packet type  (Int32LE)
 *   N bytes – Body         (null-terminated UTF-8)
 *   1 byte  – Empty string terminator (0x00)
 *
 * Long responses are split across several packets, with nothing marking the
 * last one. Each command is therefore followed by an empty RESPONSE_VALUE
 * packet (the "terminator"): the server handles packets in order and mirrors
 * it back, so receiving it means the response is complete.
 *
 * Events:
 *   "disconnect" – an established session was closed by the remote side
 *   "error"      – socket error
 *   "response"   – any packet received
 */
export class RconClient extends EventEmitter {
  private socket: net.Socket | null = null;
  private authenticated = false;
  private requestId = 0;
  private pendingAuth: PendingAuth | null = null;
  private pendingCommands = new Map<number, PendingCommand>();
  /** Set once the server has mirrored a terminator on this connection. */
  private mirrorsTerminator = false;
  /** Rejects the in-flight `connect()` call, if any. */
  private abortConnect: ((error: Error) => void) | null = null;
  private responseBuffer = Buffer.alloc(0);

  /** Encode a packet following the Source RCON protocol. */
  private encodePacket(type: number, body: string): { id: number; packet: Buffer } {
    const id = ++this.requestId;
    const bodyBuffer = Buffer.from(body, "utf8");
    // size = 4 (id) + 4 (type) + body length + 1 (body null) + 1 (terminator null)
    const size = 4 + 4 + bodyBuffer.length + 1 + 1;

    const packet = Buffer.alloc(4 + size);
    packet.writeInt32LE(size, 0);
    packet.writeInt32LE(id, 4);
    packet.writeInt32LE(type, 8);
    bodyBuffer.copy(packet, 12);
    packet.writeUInt8(0, 12 + bodyBuffer.length); // body null terminator
    packet.writeUInt8(0, 12 + bodyBuffer.length + 1); // empty string terminator

    return { id, packet };
  }

  /** Decode a single packet from the buffer. Returns `null` if incomplete. */
  private decodePacket(buffer: Buffer): RconPacket | null {
    if (buffer.length < 4) return null;

    const size = buffer.readInt32LE(0);
    if (size < MIN_PACKET_SIZE || size > MAX_PACKET_SIZE) return null;

    const totalLength = size + 4;
    if (buffer.length < totalLength) return null;

    const id = buffer.readInt32LE(4);
    const type = buffer.readInt32LE(8);
    const rawBody = buffer.subarray(12, 12 + size - 10);

    return { size, id, type, body: rawBody.toString("utf8"), rawBody, totalLength };
  }

  /** Handle incoming TCP data (may contain multiple or partial packets). */
  private handleData(data: Buffer): void {
    this.responseBuffer = Buffer.concat([this.responseBuffer, data]);
    const { socket } = this;

    let packet: RconPacket | null;
    while ((packet = this.decodePacket(this.responseBuffer)) !== null) {
      this.responseBuffer = this.responseBuffer.subarray(packet.totalLength);
      this.handlePacket(packet);
    }

    // A bogus size would stall the stream or buffer data without limit
    if (this.responseBuffer.length >= 4) {
      const size = this.responseBuffer.readInt32LE(0);
      if (size < MIN_PACKET_SIZE || size > MAX_PACKET_SIZE) {
        socket?.destroy(new Error("Invalid RCON packet received"));
      }
    }
  }

  /** Route a decoded packet to the matching pending request. */
  private handlePacket(packet: RconPacket): void {
    if (this.pendingAuth) {
      this.handleAuthPacket(this.pendingAuth, packet);
    } else {
      this.handleCommandPacket(packet);
    }
    this.emit("response", packet);
  }

  private handleAuthPacket(auth: PendingAuth, packet: RconPacket): void {
    // Servers may send an empty RESPONSE_VALUE before the actual AUTH_RESPONSE.
    if (packet.type !== PacketType.AUTH_RESPONSE) return;

    if (packet.id === -1) {
      this.pendingAuth = null;
      auth.reject(new Error("Authentication failed: wrong RCON password"));
    } else if (packet.id === auth.id) {
      this.pendingAuth = null;
      this.authenticated = true;
      auth.resolve();
    }
  }

  private handleCommandPacket(packet: RconPacket): void {
    const command = this.pendingCommands.get(packet.id);
    if (command) {
      command.chunks.push(packet.rawBody);
      if (!this.mirrorsTerminator) {
        if (command.idleTimer) clearTimeout(command.idleTimer);
        command.idleTimer = setTimeout(() => this.completeCommand(command), RESPONSE_IDLE_MS);
      }
      return;
    }

    for (const pending of this.pendingCommands.values()) {
      if (pending.terminatorId === packet.id) {
        this.mirrorsTerminator = true;
        this.completeCommand(pending);
        return;
      }
    }
  }

  private completeCommand(command: PendingCommand): void {
    // Join the bytes before decoding: a character may be split across packets.
    command.resolve(Buffer.concat(command.chunks).toString("utf8"));
  }

  /** Send the authentication packet. */
  private authenticate(password: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const { id, packet } = this.encodePacket(PacketType.AUTH, password);

      const timer = setTimeout(() => {
        this.pendingAuth = null;
        reject(new Error("Authentication timed out"));
      }, AUTH_TIMEOUT_MS);

      this.pendingAuth = {
        id,
        resolve: () => {
          clearTimeout(timer);
          resolve();
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      };

      this.socket!.write(packet);
    });
  }

  /** Connect and authenticate to the RCON server. */
  connect(host: string, port: number, password: string, timeout = 5_000): Promise<void> {
    this.disconnect();

    return new Promise((resolve, reject) => {
      const socket = new net.Socket();
      this.socket = socket;
      this.requestId = 0;
      this.mirrorsTerminator = false;

      const fail = (err: Error) => {
        clearTimeout(connectTimer);
        this.abortConnect = null;
        if (this.socket === socket) this.disconnect();
        reject(err);
      };
      this.abortConnect = fail;

      const connectTimer = setTimeout(() => fail(new Error("Connection timed out")), timeout);

      socket.connect(port, host, () => {
        clearTimeout(connectTimer);
        if (this.socket !== socket) return;
        this.authenticate(password).then(() => {
          this.abortConnect = null;
          resolve();
        }, fail);
      });

      // Once disconnect() or a newer connect() has detached this socket, its
      // late events must not affect the current state.
      socket.on("data", (data) => {
        if (this.socket === socket) this.handleData(data);
      });

      socket.on("error", (err) => {
        if (this.socket !== socket) return;
        this.emit("error", err);
        this.abortConnect?.(err);
      });

      socket.on("close", () => {
        if (this.socket !== socket) return;
        const wasAuthenticated = this.authenticated;
        this.disconnect();
        if (wasAuthenticated) this.emit("disconnect");
      });
    });
  }

  /** Execute an RCON command and return the complete server response. */
  execute(command: string, timeout = COMMAND_TIMEOUT_MS): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!this.socket || !this.authenticated) {
        return reject(new Error("Not authenticated"));
      }

      const request = this.encodePacket(PacketType.EXEC_COMMAND, command);
      const terminator = this.encodePacket(PacketType.RESPONSE_VALUE, "");

      const settle = () => {
        clearTimeout(timer);
        if (pending.idleTimer) clearTimeout(pending.idleTimer);
        this.pendingCommands.delete(request.id);
      };
      const pending: PendingCommand = {
        terminatorId: terminator.id,
        chunks: [],
        idleTimer: null,
        resolve: (response) => {
          settle();
          resolve(response);
        },
        reject: (err) => {
          settle();
          reject(err);
        },
      };
      const timer = setTimeout(() => pending.reject(new Error("Command timed out")), timeout);

      this.pendingCommands.set(request.id, pending);
      this.socket.write(request.packet);
      this.socket.write(terminator.packet);
    });
  }

  /** Close the connection. Any in-flight request is rejected immediately. */
  disconnect(): void {
    const { socket, pendingAuth, abortConnect } = this;
    this.socket = null;
    this.authenticated = false;
    this.pendingAuth = null;
    this.abortConnect = null;
    this.responseBuffer = Buffer.alloc(0);
    socket?.destroy();

    const error = new Error("Connection closed");
    pendingAuth?.reject(error);
    abortConnect?.(error);
    for (const pending of [...this.pendingCommands.values()]) {
      pending.reject(error);
    }
  }

  /** Whether the client is currently connected and authenticated. */
  get isConnected(): boolean {
    return this.socket !== null && !this.socket.destroyed && this.authenticated;
  }
}
