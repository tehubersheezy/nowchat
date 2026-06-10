export type Role = "process_owner" | "team_lead" | "director";

export const isRole = (value: string): value is Role =>
  value === "process_owner" || value === "team_lead" || value === "director";

export interface PromptSuggestion {
  title: string;
  label: string;
  prompt: string;
}

export const ROLE_OPTIONS: Array<{ id: Role; label: string }> = [
  { id: "team_lead", label: "Team lead" },
  { id: "process_owner", label: "Process owner" },
  { id: "director", label: "Director" },
];

export const ROLE_SUGGESTIONS: Record<Role, PromptSuggestion[]> = {
  team_lead: [
    {
      title: "Queue health",
      label: "open tickets by group, aging",
      prompt:
        "Show me queue health: open incidents by assignment group with aging buckets (0-1d, 1-7d, 7-30d, >30d).",
    },
    {
      title: "P1/P2 right now",
      label: "active critical incidents",
      prompt: "What P1 and P2 incidents are active right now, and who owns them?",
    },
    {
      title: "SLA at risk",
      label: "approaching breach",
      prompt: "Which open tickets have SLAs approaching breach (>75% elapsed)?",
    },
    {
      title: "Workload balance",
      label: "open tickets per assignee",
      prompt: "Chart open incident count per assignee on my teams — who's overloaded?",
    },
  ],
  process_owner: [
    {
      title: "Incident process health",
      label: "reopen rate, SLA, missing CIs",
      prompt:
        "Assess incident process health over the last 90 days: reopen rate, SLA attainment, and % of incidents without a CI.",
    },
    {
      title: "Emergency changes",
      label: "% emergency, success rate",
      prompt:
        "Show emergency change percentage and change success rate by month for the last 6 months.",
    },
    {
      title: "Recurring issues",
      label: "incidents per problem",
      prompt:
        "Which problems have the most linked incidents? Surface recurring-issue candidates.",
    },
    {
      title: "Stuck requests",
      label: "RITMs by stage and age",
      prompt: "Where are requested items getting stuck? Chart open RITMs by stage and age.",
    },
  ],
  director: [
    {
      title: "Lay of the land",
      label: "headline KPIs this month",
      prompt:
        "Give me the lay of the land: incident volume trend, MTTR, SLA attainment, and change success rate for the last 90 days.",
    },
    {
      title: "Volume trend",
      label: "incidents/day, last 30 days",
      prompt: "Show incident volume per day for the last 30 days as a line chart with a trend annotation.",
    },
    {
      title: "Where's the risk",
      label: "aging P1s, recurring problems",
      prompt:
        "Where is the operational risk concentrated? Aging high-priority incidents, recurring problems, and CIs with the most incidents.",
    },
    {
      title: "Scorecards",
      label: "PA indicators snapshot",
      prompt: "Show my Performance Analytics scorecards and flag anything off target.",
    },
  ],
};
