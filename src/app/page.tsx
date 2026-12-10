import { Walk } from "@/components/walk/Walk";
import { ResumeContent } from "@/components/ResumeContent";
import { BackToHouse } from "@/components/ResumeOverlay";
import "./walk.css";

// The résumé comes in rendered on the server, for the walk to show over the street without leaving the page
export default function Home() {
  return <Walk resume={<ResumeContent over footer={<BackToHouse />} />} />;
}
