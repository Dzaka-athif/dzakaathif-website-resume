import { ResumeContent } from "@/components/ResumeContent";
import { BackToHouse, ResumeOverlay } from "@/components/ResumeOverlay";

// "or read it as a page" from the home page: the résumé slides over the house instead of replacing it.
export default function ResumeModal() {
  return (
    <ResumeOverlay>
      <ResumeContent footer={<BackToHouse />} />
    </ResumeOverlay>
  );
}
