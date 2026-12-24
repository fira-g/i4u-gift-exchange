import { createRoot } from "react-dom/client";
import { MotionConfig } from "framer-motion";
import { Admin, Player, Projector } from "./pages";
import "@fontsource-variable/fraunces";
import "@fontsource/noto-serif-ethiopic";
import "./index.css";

const Page = { "#admin": Admin, "#projector": Projector }[location.hash] ?? Player;
onhashchange = () => location.reload();
createRoot(document.getElementById("root")!).render(<MotionConfig reducedMotion="user"><Page /></MotionConfig>);
