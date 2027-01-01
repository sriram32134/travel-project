import "dotenv/config";
import { TavilySearch } from "@langchain/tavily";

export const imageTool = new TavilySearch({
  tavilyApiKey: process.env.TAVILY_API_KEY!,
  maxResults: 5,
  includeImages: true,
  includeImageDescriptions: true,
  searchDepth: "basic",
});

