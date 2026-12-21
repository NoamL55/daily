import { Lightbulb } from "lucide-react";
import { InnovationSectionHeading } from "@/components/sections/InnovationComparison";
import { InnovationProposals } from "@/components/sections/InnovationProposals";
import { loadProposalData } from "@/lib/innovation-decisions";
import { proposalView } from "@/lib/innovation-proposals";
import type { Innovation, InnovationProject } from "@/lib/schema/innovation";

/** Rubrique « Propositions » commune aux pages DARS et Le Dernier Soleil (données lues côté serveur). */
export async function InnovationProposalsSection({ project, items, view }: { project: InnovationProject; items: Innovation[]; view: unknown }) {
  const data = await loadProposalData(project, items);
  return (
    <section aria-labelledby="propositions">
      <InnovationSectionHeading id="propositions" icon={<Lightbulb size={17} />} title="Propositions d'amélioration" />
      <InnovationProposals project={project} initialView={proposalView(view)} {...data} />
    </section>
  );
}
