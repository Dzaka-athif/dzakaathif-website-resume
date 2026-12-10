"use client";

/** Prints the résumé, or saves it as a PDF from the print dialog. */
export function PrintButton() {
  return (
    <button type="button" className="plate-btn" onClick={() => window.print()}>
      Save as PDF
    </button>
  );
}
