export const supportTopics = {
  account: "Account & sign-in",
  library: "My shelves & reading",
  discovery: "Books & recommendations",
  bug: "Something isn’t working",
  feedback: "An idea for Shelves",
} as const;
export type SupportRequest = {
  id: string;
  name: string;
  email: string;
  topic: keyof typeof supportTopics;
  message: string;
  context: string;
  appVersion: string;
  status: "open" | "closed";
  createdAt: string;
  updatedAt: string;
};
