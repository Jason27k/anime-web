import { clerkSetup } from "@clerk/testing/playwright";

// Fetches a Clerk testing token, which lets the tests past bot detection.
export default async function globalSetup() {
  await clerkSetup();
}
