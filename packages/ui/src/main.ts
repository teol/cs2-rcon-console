import { mount } from "svelte";
import AuthGate from "./components/AuthGate.svelte";
import "./app.css";

mount(AuthGate, { target: document.getElementById("app")! });
