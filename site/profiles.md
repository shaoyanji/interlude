# Receiving agents

Interlude wraps the same validated packet in a prompt you can review and paste. The wrapper uses JSON for context. Model selection affects the request and delimiters. It leaves the portable data model intact. The choices below are prompt design decisions based on vendor guidance, without live model benchmarking.

## Any agent

Choose this for a local model or an unknown chat interface. The objective, reference data and requested output appear as plain text. Use a raw data export when another tool already consumes the schema.

## Claude

Separate the example or context from instructions with XML tags. Escape user-provided XML delimiters so text in an excerpt stays inside the context element. [Anthropic prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices)

## DeepSeek

The kickoff asks for JSON explicitly and includes an example of the expected object. The resume prompt labels its context as JSON and asks for a useful next step. API clients using JSON mode also set response_format to {"type":"json_object"} and allow enough output tokens for a complete response. Pasting text in a chat only sets the prompt. [DeepSeek JSON Output](https://api-docs.deepseek.com/guides/json_mode)

## OpenAI reasoning

Give a direct objective, delimit the reference material and state completion criteria. Use the user's constraints and testable outcomes to judge completion. [OpenAI reasoning best practices](https://developers.openai.com/api/docs/guides/reasoning-best-practices/)

## Gemini

Place long context first. Anchor the task to the preceding material and finish with the required output format. [Google prompt design strategies](https://ai.google.dev/gemini-api/docs/prompting-strategies)
