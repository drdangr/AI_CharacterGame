import { describe, it, expect, vi, beforeEach } from "vitest";

// vi.hoisted гарантирует что mockCreate будет объявлен ДО подъёма vi.mock
const { mockCreate } = vi.hoisted(() => ({
  mockCreate: vi.fn(),
}));

vi.mock("@anthropic-ai/sdk", () => ({
  default: class MockAnthropic {
    messages = { create: mockCreate };
  },
}));

import { claudeMessage, claudeWithTools } from "./claude";

describe("claudeMessage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns text from successful response", async () => {
    mockCreate.mockResolvedValueOnce({
      content: [{ type: "text", text: "Привет, герой!" }],
      stop_reason: "end_turn",
    });

    const result = await claudeMessage("system prompt", [
      { role: "user", content: "Привет" },
    ]);
    expect(result).toBe("Привет, герой!");
  });

  it("returns '...' when content has no text blocks", async () => {
    mockCreate.mockResolvedValueOnce({ content: [], stop_reason: "end_turn" });
    const result = await claudeMessage("sys", []);
    expect(result).toBe("...");
  });

  it("returns error message on exception", async () => {
    mockCreate.mockRejectedValueOnce(new Error("Network error"));
    const result = await claudeMessage("sys", []);
    expect(result).toContain("Ошибка");
  });
});

describe("claudeWithTools", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns text when no tool_use blocks", async () => {
    mockCreate.mockResolvedValueOnce({
      content: [{ type: "text", text: "Финальный ответ" }],
      stop_reason: "end_turn",
    });

    const result = await claudeWithTools(
      "sys", [], [], () => "result"
    );
    expect(result).toBe("Финальный ответ");
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it("executes tool and continues loop", async () => {
    const toolHandler = vi.fn().mockReturnValue("Инвентарь: пустой");

    // Первый вызов: tool_use блок
    mockCreate.mockResolvedValueOnce({
      content: [
        { type: "tool_use", id: "tu-1", name: "read_inventory", input: {} },
      ],
      stop_reason: "tool_use",
    });

    // Второй вызов: финальный текст
    mockCreate.mockResolvedValueOnce({
      content: [{ type: "text", text: "Рапорт готов" }],
      stop_reason: "end_turn",
    });

    const result = await claudeWithTools("sys", [], [], toolHandler);
    expect(result).toBe("Рапорт готов");
    expect(mockCreate).toHaveBeenCalledTimes(2);
    expect(toolHandler).toHaveBeenCalledWith("read_inventory", {});
  });

  it("returns '...' when max rounds exceeded", async () => {
    // Всегда возвращает tool_use — 8 раундов
    mockCreate.mockResolvedValue({
      content: [{ type: "tool_use", id: "tu-x", name: "read_inventory", input: {} }],
      stop_reason: "tool_use",
    });

    const result = await claudeWithTools("sys", [], [], () => "result");
    expect(result).toBe("...");
    expect(mockCreate).toHaveBeenCalledTimes(8);
  });

  it("returns error message on exception", async () => {
    mockCreate.mockRejectedValueOnce(new Error("API Error"));
    const result = await claudeWithTools("sys", [], [], () => "");
    expect(result).toContain("Ошибка");
  });
});
