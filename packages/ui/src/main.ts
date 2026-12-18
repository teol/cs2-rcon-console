import "@fontsource-variable/atkinson-hyperlegible-mono";
import "@fontsource-variable/atkinson-hyperlegible-next";
import { mount } from "svelte";
import AuthGate from "./components/AuthGate.svelte";
import "./app.css";

mount(AuthGate, { target: document.getElementById("app")! });
