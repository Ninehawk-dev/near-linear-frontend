import type { Metadata } from "next";
import { WorkflowRulesView } from "./WorkflowRulesView";

export const metadata: Metadata = { title: "Workflow Rules" };

export default function WorkflowRulesPage() {
  return <WorkflowRulesView />;
}
