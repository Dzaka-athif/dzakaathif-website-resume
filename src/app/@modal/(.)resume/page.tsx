import { ResumeContent } from "@/components/ResumeContent";
import { BackToHouse, ResumeOverlay } from "@/components/ResumeOverlay";

// Opened from the walk (or the house): the résumé slides over the page instead of replacing it.
export default function ResumeModal() {
  return (
    <ResumeOverlay>
      <ResumeContent over footer={<BackToHouse />} />
    </ResumeOverlay>
  );
}
