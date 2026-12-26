/**
 * The Groq model behind the chatbot, study planner and timetable reader.
 * Providers retire models, so it can be changed with GROQ_MODEL without a release.
 */
const DEFAULT_MODEL = 'openai/gpt-oss-120b';

function groqModel(override) {
  const model = override || process.env.GROQ_MODEL || DEFAULT_MODEL;
  // gpt-oss models spend output tokens on reasoning; keep that short so the
  // answer fits in the budget. Other models reject the parameter.
  return model.startsWith('openai/gpt-oss') ? { model, reasoning_effort: 'low' } : { model };
}

module.exports = { groqModel };
