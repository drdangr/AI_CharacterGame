import Anthropic from "@anthropic-ai/sdk";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const MODEL = "claude-sonnet-4-20250514";

// Простой вызов без инструментов — для GM-интро и чата с персонажем
export async function claudeMessage(
  system: string,
  messages: Anthropic.MessageParam[],
  maxTokens = 900
): Promise<string> {
  try {
    const response = await anthropic.messages.create({
      model: MODEL,
      max_tokens: maxTokens,
      system,
      messages,
    });
    return (
      response.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("") || "..."
    );
  } catch (err) {
    console.error("[claude] claudeMessage error:", err);
    return "⚠️ Ошибка соединения.";
  }
}

// Tool-use цикл — до 8 раундов — для рапортов персонажей и резолюции GM
// Точная копия логики из оригинального claudeTools(), перенесённая на Anthropic SDK
export async function claudeWithTools(
  system: string,
  initialMessages: Anthropic.MessageParam[],
  tools: Anthropic.Tool[],
  toolHandler: (name: string, input: Record<string, unknown>) => string,
  maxTokens = 900
): Promise<string> {
  try {
    const messages: Anthropic.MessageParam[] = [...initialMessages];

    for (let round = 0; round < 8; round++) {
      const response = await anthropic.messages.create({
        model: MODEL,
        max_tokens: maxTokens,
        system,
        messages,
        tools,
      });

      const toolUses = response.content.filter(
        (b): b is Anthropic.ToolUseBlock => b.type === "tool_use"
      );

      if (toolUses.length === 0) {
        // Финальный текстовый ответ
        return (
          response.content
            .filter((b): b is Anthropic.TextBlock => b.type === "text")
            .map((b) => b.text)
            .join("") || "..."
        );
      }

      // Добавляем ответ ассистента с tool_use блоками
      messages.push({ role: "assistant", content: response.content });

      // Выполняем инструменты и формируем результаты
      const toolResults: Anthropic.ToolResultBlockParam[] = toolUses.map(
        (tu) => ({
          type: "tool_result",
          tool_use_id: tu.id,
          content: toolHandler(tu.name, tu.input as Record<string, unknown>),
        })
      );

      messages.push({ role: "user", content: toolResults });
    }

    return "..."; // превысили максимум раундов
  } catch (err) {
    console.error("[claude] claudeWithTools error:", err);
    return "⚠️ Ошибка соединения.";
  }
}
