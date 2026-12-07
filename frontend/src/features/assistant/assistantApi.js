import { json, request } from "../../shared/api/http";

export const openAssistantEvent = "open-assistant";

export const assistantApi = {
  chat: (message, userLat, userLng) =>
    request("/chat", {
      method: "POST",
      body: json({ message, userLat, userLng }),
    }),
};
