export const categories = {
  notes: "Study notes", ncert: "NCERT solutions", questions: "Important questions",
  "past-papers": "Previous-year questions and papers", "sample-papers": "Sample papers",
  worksheets: "Worksheets", formulas: "Formula sheets", "question-banks": "Question banks",
  revision: "Revision notes", textbooks: "Textbook links", "mind-maps": "Mind maps",
  "lab-manuals": "Lab manuals", "answer-keys": "Answer keys",
};

export const difficulty = { questions: "Intermediate", worksheets: "Easy", "question-banks": "Advanced",
  "sample-papers": "Intermediate", "past-papers": "Advanced" };

export function samples(subject, chapter, board, position) {
  const kinds = ["notes", "worksheets", "questions"];
  if (board === "CBSE" && ["Mathematics", "Physics", "Science", "Chemistry"].includes(subject)) kinds.push("ncert");
  if (subject === "Mathematics") kinds.push("formulas");
  if (["Science", "Physics", "Chemistry"].includes(subject)) kinds.push("lab-manuals");
  if (position === 0) kinds.push("revision", "textbooks", "mind-maps");
  else kinds.push("question-banks", "answer-keys");
  if (chapter === "Trigonometry") kinds.push("past-papers", "sample-papers");
  const items = kinds.map(kind => ({
    kind, title: chapter + " · " + categories[kind], published: true,
  }));
  if (chapter === "Real Numbers") {
    items.push({ kind: "notes", title: "Prime factorisation explained", published: true });
  }
  items.push({ kind: "revision", title: "Editorial draft", published: false });
  return items;
}
