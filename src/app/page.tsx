import { Welcome } from "@/components/welcome/Welcome";
import { demoMode } from "@/server/mode";
export default function Page() { return <Welcome demo={demoMode()} />; }
