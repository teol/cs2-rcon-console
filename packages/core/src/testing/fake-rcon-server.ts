import net from "node:net";

/** Build a raw Source RCON packet. */
export function buildPacket(id: number, type: number, body: string | Buffer = ""): Buffer {
  const bodyBuf = Buffer.from(body as string);
  const packet = Buffer.alloc(14 + bodyBuf.length);
  packet.writeInt32LE(10 + bodyBuf.length, 0);
  packet.writeInt32LE(id, 4);
  packet.writeInt32LE(type, 8);
  bodyBuf.copy(packet, 12);
  return packet;
}

export interface FakeRconServerOptions {
  password?: string;
  /** Mirror empty RESPONSE_VALUE packets back, as Source servers do. */
  echoTerminator?: boolean;
  /** Send an empty RESPONSE_VALUE before the AUTH_RESPONSE, as documented by Valve. */
  emptyPacketBeforeAuth?: boolean;
  /** Response chunks for a command (one packet each), or `null` to never answer. */
  respond?: (command: string) => (string | Buffer)[] | null;
}

/** Minimal in-process RCON server speaking the real TCP protocol, for tests. */
export class FakeRconServer {
  readonly commands: string[] = [];
  readonly sockets = new Set<net.Socket>();
  private readonly server: net.Server;

  constructor(private readonly options: FakeRconServerOptions = {}) {
    this.server = net.createServer((socket) => this.handleConnection(socket));
  }

  get port(): number {
    return (this.server.address() as net.AddressInfo).port;
  }

  async start(): Promise<this> {
    await new Promise<void>((resolve) => this.server.listen(0, "127.0.0.1", resolve));
    return this;
  }

  async stop(): Promise<void> {
    this.dropConnections();
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  dropConnections(): void {
    for (const socket of this.sockets) socket.destroy();
  }

  private handleConnection(socket: net.Socket): void {
    this.sockets.add(socket);
    socket.on("close", () => this.sockets.delete(socket));
    socket.on("error", () => {});

    let pending = Buffer.alloc(0);
    socket.on("data", (data) => {
      pending = Buffer.concat([pending, data]);
      while (pending.length >= 4 && pending.length >= pending.readInt32LE(0) + 4) {
        const total = pending.readInt32LE(0) + 4;
        const id = pending.readInt32LE(4);
        const type = pending.readInt32LE(8);
        const body = pending.toString("utf8", 12, total - 2);
        pending = pending.subarray(total);
        this.handlePacket(socket, id, type, body);
      }
    });
  }

  private handlePacket(socket: net.Socket, id: number, type: number, body: string): void {
    const {
      password = "pw",
      echoTerminator = true,
      emptyPacketBeforeAuth = true,
      respond = () => ["ok"],
    } = this.options;

    if (type === 3) {
      if (emptyPacketBeforeAuth) socket.write(buildPacket(id, 0));
      socket.write(buildPacket(body === password ? id : -1, 2));
    } else if (type === 2) {
      this.commands.push(body);
      for (const chunk of respond(body) ?? []) socket.write(buildPacket(id, 0, chunk));
    } else if (echoTerminator) {
      // Source servers mirror the packet, then send a second one with this body.
      socket.write(buildPacket(id, 0));
      socket.write(buildPacket(id, 0, Buffer.from([0, 1, 0, 0])));
    }
  }
}
