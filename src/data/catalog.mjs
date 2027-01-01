import { samplePDF } from "../../public/js/pdf-source.mjs";

// Representative topics only. Chapter positions indicate sample order within each subject.
import { categories, difficulty, samples } from "./resources.mjs";
export { categories };

const boards = [
  ["cbse", "CBSE", [9, 10, 11, 12]],
  ["icse", "ICSE", [9, 10]],
  ["isc", "ISC", [11, 12]],
  ["maharashtra/ssc", "Maharashtra SSC", [9, 10], ["English", "Marathi"]],
  ["maharashtra/hsc", "Maharashtra HSC", [11, 12], ["English", "Marathi"]],
];

const streams = { science: "Science", commerce: "Commerce", arts: "Arts / Humanities" };
const topics = {
  junior: [
    ["Mathematics", "math", ["Number Systems", "Polynomials"], ["Real Numbers", "Polynomials", "Trigonometry"]],
    ["Physics", "physics", ["Motion", "Force and Motion"], ["Light", "Electricity"]],
    ["Chemistry", "chemistry", ["Matter Around Us", "Atoms and Molecules"], ["Chemical Reactions", "Acids, Bases and Salts"]],
  ],
  science: [
    ["Mathematics", "math", ["Sets", "Trigonometric Functions"], ["Matrices", "Integrals"]],
    ["Physics", "physics", ["Units and Measurements", "Laws of Motion"], ["Electric Charges", "Current Electricity"]],
    ["Chemistry", "chemistry", ["Structure of Atom", "Chemical Bonding"], ["Solutions", "Electrochemistry"]],
  ],
  commerce: [
    ["Accountancy", "ledger", ["Accounting Basics", "Journal Entries"], ["Partnership Accounts", "Cash Flow Statements"]],
    ["Business Studies", "briefcase", ["Nature of Business", "Business Services"], ["Management", "Marketing"]],
    ["Economics", "chart", ["Demand", "Supply"], ["National Income", "Money and Banking"]],
  ],
  arts: [
    ["History", "history", ["Early Cities", "Nomadic Empires"], ["Harappan Cities", "Early States"]],
    ["Geography", "globe", ["Earth and Its Origin", "Landforms"], ["Human Geography", "Population"]],
    ["Political Science", "book", ["Constitution", "Rights"], ["Contemporary Politics", "Globalisation"]],
  ],
};

function subjectsFor(key, grade, stream) {
  const subjects = topics[stream || "junior"].map(([name, art, first, second]) =>
    ({ name, art, chapters: grade === 10 || grade === 12 ? second : first }));
  if (grade <= 10 && ["cbse", "maharashtra/ssc"].includes(key)) {
    const [math, physics, chemistry] = subjects;
    return [math, {
      name: "Science", art: "physics", chapters: [...chemistry.chapters, ...physics.chapters],
    }, {
      name: "English", art: "book", chapters: ["Reading Comprehension", "Letter Writing"],
    }];
  }
  return subjects;
}

const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export const drafts = [];
export const profiles = [];
export const resources = [];
export const routes = new Map();

function addProfile(profile) {
  profiles.push(profile);
  routes.set(profile.path, { page: "subjects", profile });
  profile.subjects = subjectsFor(profile.key, profile.grade, profile.stream);
  for (const subject of profile.subjects) {
    subject.path = profile.path + "/" + slug(subject.name);
    const context = { profile, subject };
    routes.set(subject.path, { page: "subject", ...context });
    subject.chapters = subject.chapters.map((name, i) => {
      const path = subject.path + "/" + slug(name);
      const chapter = { name, number: i + 1, path, items: [] };
      const scope = { ...context, chapter };
      routes.set(path, { page: "chapter", ...scope });
      const entries = samples(subject.name, name, profile.board, i);
      for (const [index, item] of entries.entries()) {
        const category = path + "/" + item.kind;
        const resource = {
          ...item, profile, subject: subject.name, chapter: name, chapterPath: path,
          type: categories[item.kind], difficulty: difficulty[item.kind], order: index,
          path: category + "/" + slug(item.title), format: item.kind === "textbooks" ? "Link" : "PDF",
          documentUrl: item.kind === "textbooks" ? null : samplePDF,
        };
        if (!resource.published) {
          drafts.push(resource);
          continue;
        }
        chapter.items.push(resource);
        resources.push(resource);
        routes.set(category, { page: "category", ...scope, kind: item.kind });
        routes.set(resource.path, { page: "detail", ...scope, resource });
        if (resource.format === "PDF") routes.set(resource.path + "/preview", { page: "viewer", ...scope, resource });
      }
      return chapter;
    });
    subject.items = subject.chapters.flatMap(chapter => chapter.items);
  }
  profile.items = profile.subjects.flatMap(subject => subject.items);
}

for (const [key, board, grades, mediums = ["English"]] of boards) {
  for (const grade of grades) {
    for (const stream of grade >= 11 ? Object.keys(streams) : [""]) {
      for (const medium of mediums) {
        const path = ["/" + key, "class-" + grade, stream, medium === "English" ? "" : slug(medium)]
          .filter(Boolean).join("/");
        const label = [board, "Class " + grade, streams[stream], mediums.length > 1 && medium]
          .filter(Boolean).join(" · ");
        addProfile({ key, board, grade, stream, track: streams[stream], medium, path, label,
          state: key.startsWith("maharashtra/") ? "Maharashtra" : null,
          academicYear: "2026-27", syllabus: { sample: true, reference: null },
        });
      }
    }
  }
}

export const defaultProfile = profiles.find(profile => profile.path === "/cbse/class-10");
