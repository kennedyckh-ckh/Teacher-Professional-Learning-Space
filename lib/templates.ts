import { QA_PART } from "./qa";

export interface StageTemplate {
  title: string;
  instructions: string;
  questions: { text: string; required: boolean; heading?: string; options?: string[]; wall?: "off" | "group" | "class" }[];
  tags: string[];
  contributionTypes?: string[];
  /** "individual": each person submits each answer on its own (no group submission). Default "group". */
  submitMode?: "group" | "individual";
  /** "qa": a questions-and-answers page instead of guiding questions and entries. Default "work". */
  kind?: "work" | "qa";
  /** Video Analysis: the label of the video episode shown on this part (for example "Video Episode 1"). Default none. */
  episodeLabel?: string;
}
export interface Template {
  key: string;
  label: string;
  description: string;
  stages: StageTemplate[];
  /** Video Analysis only: this template lets the facilitator label the video episode and choose the noticing prompts. */
  video?: boolean;
}

const AGREE = ["Agree", "Disagree"];

/** Part 4 of every template: an optional questions-and-answers page. Switch it off in the Parts tab if you do not need it. */
const qaStage = (): StageTemplate => ({ title: QA_PART.title, instructions: QA_PART.instructions, questions: [], tags: [], contributionTypes: ["text"], kind: "qa" });

const blankStage = (n: number): StageTemplate => ({ title: `Part ${n}`, instructions: "", questions: [], tags: [] });

/** Neutral, optional starting points. Facilitators can rename and rewrite everything. */
export const TEMPLATES: Template[] = [
  { key: "blank", label: "Blank (Part 1, 2, 3, Q&A)", description: "Neutral stages with no questions, and a Q&A page.", stages: [blankStage(1), blankStage(2), blankStage(3)] },
  {
    key: "discussion",
    label: "Discussion",
    description: "Share views, respond to others, and reach a group position.",
    stages: [
      { title: "Part 1: Initial views", instructions: "Share your own view before discussing with the group.", questions: [{ text: "What is your view on the topic, and why?", required: true }], tags: ["Claim", "Reason", "Example", "Question"] },
      { title: "Part 2: Group discussion", instructions: "Respond to ideas from your group.", questions: [{ text: "Where do you agree or disagree with your group, and why?", required: true }], tags: ["Agree", "Disagree", "Question", "Evidence"] },
      { title: "Part 3: Group position", instructions: "Record what the group can agree on, and what remains open.", questions: [{ text: "What is your group's position, and what is still unresolved?", required: true }], tags: ["Position", "Open question"] },
    ],
  },
  {
    key: "inquiry",
    label: "Inquiry",
    description: "Plan an inquiry, record what you find, and explain it.",
    stages: [
      { title: "Part 1: Plan", instructions: "Describe what you want to find out and how.", questions: [{ text: "What question will you investigate, and how?", required: true }], tags: ["Question", "Prediction", "Method"] },
      { title: "Part 2: Gather", instructions: "Record what you observe or collect.", questions: [{ text: "What did you observe or collect?", required: true }], tags: ["Observation", "Data"] },
      { title: "Part 3: Explain", instructions: "Use your evidence to answer the question.", questions: [{ text: "What does the evidence suggest, and how sure are you?", required: true }], tags: ["Evidence", "Explanation", "Limitation"] },
    ],
  },
  {
    key: "case_analysis",
    label: "Case analysis",
    description: "Analyse a case, weigh options, and recommend.",
    stages: [
      { title: "Part 1: Understand the case", instructions: "Identify the key facts and issues.", questions: [{ text: "What are the key facts and issues?", required: true }], tags: ["Fact", "Issue", "Assumption"] },
      { title: "Part 2: Options", instructions: "Propose and weigh options.", questions: [{ text: "What options exist, and what are their strengths and risks?", required: true }], tags: ["Option", "Strength", "Risk"] },
      { title: "Part 3: Recommend", instructions: "Agree a recommendation with reasons.", questions: [{ text: "What do you recommend, and why?", required: true }], tags: ["Recommendation", "Reasoning"] },
    ],
  },
  {
    key: "reflection",
    label: "Reflection",
    description: "Describe an experience, interpret it, and plan what to do next.",
    stages: [
      { title: "Part 1: Describe", instructions: "Describe what happened, without judging it yet.", questions: [{ text: "What happened?", required: true }], tags: ["Description", "Feeling"] },
      { title: "Part 2: Interpret", instructions: "Offer possible explanations.", questions: [{ text: "What might explain it? What else could explain it?", required: true }], tags: ["Interpretation", "Alternative"] },
      { title: "Part 3: Next steps", instructions: "Decide what you will do differently.", questions: [{ text: "What will you do next, and what will you look for?", required: true }], tags: ["Learning", "Action"] },
    ],
  },
  {
    key: "project_planning",
    label: "Project planning",
    description: "Set goals, plan tasks and risks, and agree a timeline.",
    stages: [
      { title: "Part 1: Goals", instructions: "Agree what the project must achieve.", questions: [{ text: "What are the goals and how will you know they are met?", required: true }], tags: ["Goal", "Measure"] },
      { title: "Part 2: Plan", instructions: "Break the work into tasks and risks.", questions: [{ text: "What tasks, resources and risks do you foresee?", required: true }], tags: ["Task", "Resource", "Risk"] },
      { title: "Part 3: Timeline", instructions: "Agree who does what, and by when.", questions: [{ text: "Who does what, and by when?", required: true }], tags: ["Milestone", "Owner"] },
    ],
  },
  {
    key: "post_box",
    label: "Post-box",
    description: "Judge statements (Agree or Disagree) with reasons, see the class results, reflect on each station, then reflect openly.",
    stages: [
      {
        title: "Part 1: Post-box statements",
        instructions: "Read each statement. Choose Agree or Disagree, write your reason, then submit that statement. Submit each statement on its own as you go. Your group can see your answer. Your facilitator may open a wall of responses for a statement, for your group or for the whole class (without personal names).",
        questions: [1, 2, 3, 4].map((n) => ({ heading: `Statement ${n}`, text: `Edit this text to write statement ${n}.`, required: false, options: AGREE })),
        tags: ["Evidence", "Example", "Experience", "Question"],
        contributionTypes: ["text"],
        submitMode: "individual",
      },
      {
        title: "Part 2: Station reflections",
        instructions: "Reflect on each station you visited, and submit each station's reflection on its own. Refer to your group's reasons from Part 1 where it helps.",
        questions: [1, 2, 3, 4].map((n) => ({ heading: `Station ${n}`, text: "What did you notice at this station, and how did it change or confirm your thinking?", required: false })),
        tags: ["Noticing", "Changed my mind", "Confirmed", "Still unsure"],
        contributionTypes: ["text", "image"],
        submitMode: "individual",
      },
      {
        title: "Part 3: Open reflection",
        instructions: "Share anything you want to take away from the activity: ideas, questions, or next steps.",
        questions: [],
        tags: [],
      },
    ],
  },
];

/**
 * Video Analysis: teachers watch a video episode, say what they noticed, interpret the evidence, and decide what to do next.
 * The parts mirror the "notice, interpret, act" routine. The facilitator labels the video episode (shown on every part)
 * and chooses the prompts for each part from the lists below or writes their own.
 */
export type PromptPart = "notice" | "interpret" | "next";
export const PROMPT_PARTS: PromptPart[] = ["notice", "interpret", "next"];

export const VIDEO_PROMPT_PRESETS: Record<PromptPart, { title: string; prompts: string[]; defaults: string[] }> = {
  notice: {
    title: "Part 1: Notice",
    prompts: [
      "What did you notice?",
      "What did the teacher say or do?",
      "What did students say or do?",
      "Which moment stood out to you, and why?",
      "What exact words, actions or student work did you see?",
      "What surprised you?",
    ],
    defaults: ["What did you notice?"],
  },
  interpret: {
    title: "Part 2: Interpret",
    prompts: [
      "Interpret your evidence.",
      "What might explain what you noticed?",
      "What does the evidence suggest about students' thinking?",
      "What is another way to interpret the same evidence?",
      "Which evidence best supports your interpretation?",
    ],
    defaults: ["Interpret your evidence."],
  },
  next: {
    title: "Part 3: Next steps",
    prompts: [
      "What would you do next if this were your classroom?",
      "What would you ask the teacher or the students?",
      "What will you try, and what will you look for?",
      "What questions does this episode raise for you?",
    ],
    defaults: ["What would you do next if this were your classroom?"],
  },
};

export interface VideoOptions {
  /** Label of the video episode, applied to every part. Empty: no label yet (it can be added later in the Parts tab). */
  episodeLabel: string;
  /** Prompts per part. A part left out uses its default prompt. An empty list means a part without prompts. */
  prompts: Partial<Record<PromptPart, string[]>>;
}

const videoStages = (): StageTemplate[] => [
  {
    title: VIDEO_PROMPT_PRESETS.notice.title,
    instructions: "Watch the video episode. Describe what you noticed, and stay with what you can see and hear: specific moments, words, actions and student work. Leave judging for the next part. Submit each answer on its own.",
    questions: VIDEO_PROMPT_PRESETS.notice.defaults.map((text) => ({ text, required: false })),
    tags: ["Teacher action", "Student thinking", "Talk", "Evidence", "Question"],
    contributionTypes: ["text"],
    submitMode: "individual",
  },
  {
    title: VIDEO_PROMPT_PRESETS.interpret.title,
    instructions: "Use your evidence from Part 1 to interpret what happened in the episode. Say what your evidence points to, and what else it could mean. Submit each answer on its own.",
    questions: VIDEO_PROMPT_PRESETS.interpret.defaults.map((text) => ({ text, required: false })),
    tags: ["Interpretation", "Evidence", "Alternative", "Still unsure"],
    contributionTypes: ["text"],
    submitMode: "individual",
  },
  {
    title: VIDEO_PROMPT_PRESETS.next.title,
    instructions: "Think about what this episode means for your own practice and for your next lesson.",
    questions: VIDEO_PROMPT_PRESETS.next.defaults.map((text) => ({ text, required: false })),
    tags: ["Implication", "Next step", "Question"],
    contributionTypes: ["text"],
  },
];

TEMPLATES.push({
  key: "video_analysis",
  label: "Video Analysis",
  description: "Watch a video episode, then notice, interpret the evidence and plan next steps. You label the video episode on every part and choose the noticing prompts.",
  video: true,
  stages: videoStages(),
});

/** The template's parts with the facilitator's episode label and chosen prompts applied. Other templates are returned unchanged. */
export function applyVideoOptions(t: Template, o: VideoOptions): StageTemplate[] {
  if (!t.video) return t.stages;
  const stages = t.stages.map((s) => ({ ...s, questions: s.questions.map((q) => ({ ...q })) }));
  PROMPT_PARTS.forEach((part, i) => {
    const st = stages[i];
    const chosen = o.prompts[part];
    if (chosen) st.questions = chosen.map((text) => ({ text, required: false }));
    st.episodeLabel = o.episodeLabel;
  });
  return stages;
}

// Every template ends with the optional Q&A part (Part 4).
for (const t of TEMPLATES) t.stages.push(qaStage());

export const templateByKey = (key: string) => TEMPLATES.find((t) => t.key === key);
