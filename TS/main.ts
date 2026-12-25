type TaskStatus = "todo" | "progress" | "completed";
type KanbanTaskPriority = "low" | "medium" | "high";

interface Task {
  id: string;
  taskNumber: number;
  title: string;
  description: string;
  status: TaskStatus;
  priority: KanbanTaskPriority;
  dueDate: string | null;
  createdAt: number;
}

const STORAGE_KEY = "route-kanban-tasks";
const NEXT_TASK_NUMBER_KEY = "route-kanban-next-task-number";
const statuses: TaskStatus[] = ["todo", "progress", "completed"];
const priorities: KanbanTaskPriority[] = ["low", "medium", "high"];
const taskLists = document.querySelectorAll<HTMLDivElement>(".task-list");
const modal = document.querySelector<HTMLDivElement>("#task-modal")!;
const form = document.querySelector<HTMLFormElement>("#task-form")!;
const titleInput = document.querySelector<HTMLInputElement>("#task-title")!;
const descriptionInput = document.querySelector<HTMLTextAreaElement>("#task-description")!;
const priorityInput = document.querySelector<HTMLSelectElement>("#task-priority")!;
const dueDateInput = document.querySelector<HTMLInputElement>("#task-due-date")!;
const dueDateError = document.querySelector<HTMLParagraphElement>("#due-date-error")!;
const modalTitle = document.querySelector<HTMLHeadingElement>("#modal-title")!;
const descriptionCount = document.querySelector<HTMLSpanElement>("#description-count")!;
const submitLabel = document.querySelector<HTMLSpanElement>("#submit-task-button span")!;

let tasks = loadTasks();
const firstAvailableTaskNumber = Math.max(0, ...tasks.map((task) => task.taskNumber)) + 1;
const storedNextTaskNumber = Number(localStorage.getItem(NEXT_TASK_NUMBER_KEY));
let nextTaskNumber =
  Number.isSafeInteger(storedNextTaskNumber) &&
  storedNextTaskNumber >= firstAvailableTaskNumber
    ? storedNextTaskNumber
    : firstAvailableTaskNumber;
let editingId: string | null = null;
let draggedId: string | null = null;

function isTaskStatus(value: unknown): value is TaskStatus {
  return typeof value === "string" && statuses.includes(value as TaskStatus);
}

function isTaskPriority(value: unknown): value is KanbanTaskPriority {
  return typeof value === "string" && priorities.includes(value as KanbanTaskPriority);
}

function parseTask(value: unknown, index: number): Task {
  if (typeof value !== "object" || value === null) {
    throw new Error("Saved task data has an invalid format.");
  }

  const task = value as Record<string, unknown>;
  if (
    typeof task.id !== "string" ||
    typeof task.title !== "string" ||
    typeof task.description !== "string" ||
    !isTaskStatus(task.status)
  ) {
    throw new Error("Saved task data has an invalid format.");
  }

  return {
    id: task.id,
    taskNumber: typeof task.taskNumber === "number" && Number.isSafeInteger(task.taskNumber)
      ? task.taskNumber
      : index + 1,
    title: task.title,
    description: task.description,
    status: task.status,
    priority: isTaskPriority(task.priority) ? task.priority : "medium",
    dueDate: typeof task.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(task.dueDate)
      ? task.dueDate
      : null,
    createdAt: typeof task.createdAt === "number" ? task.createdAt : Date.now(),
  };
}

function loadTasks(): Task[] {
  const savedTasks = localStorage.getItem(STORAGE_KEY);
  if (!savedTasks) return [];

  try {
    const parsed: unknown = JSON.parse(savedTasks);
    if (!Array.isArray(parsed)) {
      throw new Error("Saved task data has an invalid format.");
    }
    return parsed.map(parseTask);
  } catch (error) {
    console.error("Unable to load saved tasks.", error);
    return [];
  }
}

function saveTasks(): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  localStorage.setItem(NEXT_TASK_NUMBER_KEY, String(nextTaskNumber));
}

function createEmptyState(): HTMLDivElement {
  const emptyState = document.createElement("div");
  emptyState.className = "flex flex-1 flex-col items-center justify-center py-10 text-center text-slate-400";

  const icon = document.createElement("div");
  icon.className = "mb-2 text-4xl text-slate-300";
  icon.setAttribute("aria-hidden", "true");
  icon.innerHTML = '<i class="fa-solid fa-folder-open" aria-hidden="true"></i>';

  const title = document.createElement("p");
  title.className = "text-sm font-medium";
  title.textContent = "No tasks yet";

  const hint = document.createElement("p");
  hint.className = "mt-1 text-xs";
  hint.textContent = "Click + to add one";

  emptyState.append(icon, title, hint);
  return emptyState;
}

function createTaskCard(task: Task): HTMLElement {
  const card = document.createElement("article");
  card.className = "group relative rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-violet-200 hover:shadow-md";
  card.draggable = true;
  card.dataset.taskId = task.id;

  const actions = document.createElement("div");
  actions.className = "flex gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100";

  const editButton = document.createElement("button");
  editButton.className = "grid h-7 w-7 place-items-center rounded-md text-xs text-slate-400 transition hover:bg-violet-50 hover:text-violet-700";
  editButton.type = "button";
  editButton.dataset.action = "edit";
  editButton.dataset.taskId = task.id;
  editButton.setAttribute("aria-label", `Edit ${task.title}`);
  editButton.title = "Edit task";
  const editIcon = document.createElement("i");
  editIcon.className = "fa-solid fa-pen-to-square";
  editIcon.setAttribute("aria-hidden", "true");
  editButton.append(editIcon);

  const deleteButton = document.createElement("button");
  deleteButton.className = "grid h-7 w-7 place-items-center rounded-md text-base text-slate-400 transition hover:bg-rose-50 hover:text-rose-600";
  deleteButton.type = "button";
  deleteButton.dataset.action = "delete";
  deleteButton.dataset.taskId = task.id;
  deleteButton.setAttribute("aria-label", `Delete ${task.title}`);
  deleteButton.title = "Delete task";
  const deleteIcon = document.createElement("i");
  deleteIcon.className = "fa-solid fa-trash-can";
  deleteIcon.setAttribute("aria-hidden", "true");
  deleteButton.append(deleteIcon);

  actions.append(editButton, deleteButton);

  const metadata = document.createElement("div");
  metadata.className = "flex items-center justify-between";

  const identifier = document.createElement("div");
  identifier.className = "flex items-center gap-2 text-[11px] text-slate-400";
  const statusDot = document.createElement("span");
  statusDot.className = `h-2 w-2 rounded-full ${task.status === "todo" ? "bg-slate-300" : task.status === "progress" ? "bg-amber-400" : "bg-emerald-400"}`;
  const taskNumber = document.createElement("span");
  taskNumber.textContent = `#${String(task.taskNumber).padStart(3, "0")}`;
  identifier.append(statusDot, taskNumber);
  metadata.append(identifier, actions);

  const title = document.createElement("h3");
  title.className = `mt-4 break-words text-sm font-semibold ${task.status === "completed" ? "text-slate-500 line-through" : "text-slate-800"}`;
  title.textContent = task.title;

  const description = document.createElement("p");
  description.className = "mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-500";
  description.textContent = task.description;
  description.hidden = !task.description;

  const badges = document.createElement("div");
  badges.className = "mt-4 flex flex-wrap items-center gap-2";
  const priorityBadge = document.createElement("span");
  const priorityColor = task.priority === "high"
    ? "bg-rose-50 text-rose-600"
    : task.priority === "low"
      ? "bg-blue-50 text-blue-600"
      : "bg-amber-50 text-amber-600";
  priorityBadge.className = `inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${priorityColor}`;
  const priorityDot = document.createElement("span");
  priorityDot.className = `h-1.5 w-1.5 rounded-full ${task.priority === "high" ? "bg-rose-500" : task.priority === "low" ? "bg-blue-500" : "bg-amber-500"}`;
  const priorityLabel = document.createElement("span");
  priorityLabel.textContent = task.priority;
  priorityBadge.append(priorityDot, priorityLabel);
  badges.append(priorityBadge);

  if (task.status === "completed") {
    const doneBadge = document.createElement("span");
    doneBadge.className = "inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold uppercase text-emerald-600";
    const doneIcon = document.createElement("i");
    doneIcon.className = "fa-solid fa-check";
    doneIcon.setAttribute("aria-hidden", "true");
    doneBadge.append(doneIcon, document.createTextNode("Done"));
    badges.append(doneBadge);
  }

  const timeRow = document.createElement("div");
  timeRow.className = "mt-4 flex items-center gap-1.5 text-xs text-slate-400";
  const timeIcon = document.createElement("i");
  timeIcon.className = "fa-regular fa-clock";
  timeIcon.setAttribute("aria-hidden", "true");
  const timeLabel = document.createElement("span");
  timeLabel.textContent = formatRelativeTime(task.createdAt);
  timeRow.append(timeIcon, timeLabel);

  const dueDateRow = document.createElement("div");
  dueDateRow.className = "mt-2 flex items-center gap-1.5 text-xs";
  const dueDateIcon = document.createElement("i");
  dueDateIcon.className = "fa-regular fa-calendar";
  dueDateIcon.setAttribute("aria-hidden", "true");
  const dueDateLabel = document.createElement("span");
  if (task.dueDate) {
    const date = new Date(`${task.dueDate}T00:00:00`);
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const isOverdue = task.dueDate < today && task.status !== "completed";
    dueDateRow.classList.add(isOverdue ? "text-rose-500" : "text-slate-400");
    dueDateLabel.textContent = `Due ${date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
    dueDateRow.append(dueDateIcon, dueDateLabel);
  }

  const divider = document.createElement("div");
  divider.className = "my-3 border-t border-slate-100";

  const transitions: Array<{ status: TaskStatus; label: string; icon: string; style: string }> =
    task.status === "todo"
      ? [
          { status: "progress", label: "Start", icon: "fa-play", style: "bg-amber-100 text-amber-700 hover:bg-amber-200" },
          { status: "completed", label: "Complete", icon: "fa-check", style: "bg-emerald-100 text-emerald-700 hover:bg-emerald-200" },
        ]
      : task.status === "progress"
        ? [
            { status: "todo", label: "To Do", icon: "fa-rotate-left", style: "bg-slate-100 text-slate-600 hover:bg-slate-200" },
            { status: "completed", label: "Complete", icon: "fa-check", style: "bg-emerald-100 text-emerald-700 hover:bg-emerald-200" },
          ]
        : [
            { status: "todo", label: "To Do", icon: "fa-rotate-left", style: "bg-slate-100 text-slate-600 hover:bg-slate-200" },
            { status: "progress", label: "Start", icon: "fa-play", style: "bg-amber-100 text-amber-700 hover:bg-amber-200" },
          ];

  const transitionButtons = document.createElement("div");
  transitionButtons.className = "flex flex-wrap gap-2";
  transitions.forEach((transition) => {
    const button = document.createElement("button");
    button.className = `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition ${transition.style}`;
    button.type = "button";
    button.dataset.action = "move";
    button.dataset.taskId = task.id;
    button.dataset.status = transition.status;
    const icon = document.createElement("i");
    icon.className = `fa-solid ${transition.icon}`;
    icon.setAttribute("aria-hidden", "true");
    button.append(icon, document.createTextNode(transition.label));
    transitionButtons.append(button);
  });

  const cardContent: HTMLElement[] = [metadata, title, description, badges, timeRow];
  if (task.dueDate) cardContent.push(dueDateRow);
  cardContent.push(divider, transitionButtons);
  card.append(...cardContent);

  card.addEventListener("dragstart", (event: DragEvent) => {
    draggedId = task.id;
    card.classList.add("opacity-50");
    event.dataTransfer?.setData("text/plain", task.id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
  });

  card.addEventListener("dragend", () => {
    draggedId = null;
    card.classList.remove("opacity-50");
  });

  return card;
}

function formatRelativeTime(timestamp: number): string {
  const elapsedMinutes = Math.floor(Math.max(0, Date.now() - timestamp) / 60_000);
  if (elapsedMinutes < 1) return "Just now";
  if (elapsedMinutes < 60) return `${elapsedMinutes} min ago`;

  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24) return `${elapsedHours} hr ago`;

  const elapsedDays = Math.floor(elapsedHours / 24);
  if (elapsedDays < 7) return `${elapsedDays} day${elapsedDays === 1 ? "" : "s"} ago`;
  return new Date(timestamp).toLocaleDateString();
}

function getLocalDateValue(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function validateDueDate(): boolean {
  const isPast = Boolean(dueDateInput.value && dueDateInput.value < getLocalDateValue(new Date()));
  dueDateInput.setCustomValidity(isPast ? "Due date cannot be in the past" : "");
  dueDateError.classList.toggle("hidden", !isPast);
  return !isPast;
}

function render(): void {
  taskLists.forEach((list) => {
    const status = list.dataset.status as TaskStatus;
    const matchingTasks = tasks.filter((task) => task.status === status);
    const count = document.querySelector<HTMLElement>(`[data-count="${status}"]`)!;
    count.textContent = `${matchingTasks.length} ${matchingTasks.length === 1 ? "task" : "tasks"}`;
    list.replaceChildren();

    if (matchingTasks.length === 0) {
      list.append(createEmptyState());
      return;
    }

    matchingTasks.forEach((task) => list.append(createTaskCard(task)));
  });
}

function openModal(task?: Task): void {
  editingId = task?.id ?? null;
  modalTitle.textContent = task ? "Edit Task" : "Create New Task";
  submitLabel.textContent = task ? "Save Changes" : "Add Task";
  titleInput.value = task?.title ?? "";
  descriptionInput.value = task?.description ?? "";
  priorityInput.value = task?.priority ?? "medium";
  dueDateInput.value = task?.dueDate ?? "";
  validateDueDate();
  descriptionCount.textContent = String(descriptionInput.value.length);
  modal.classList.remove("hidden");
  modal.classList.add("flex");
  titleInput.focus();
}

function closeModal(): void {
  modal.classList.add("hidden");
  modal.classList.remove("flex");
  form.reset();
  dueDateInput.setCustomValidity("");
  dueDateError.classList.add("hidden");
  editingId = null;
}

document.querySelector<HTMLButtonElement>("#add-task-button")!.addEventListener("click", () => openModal());
document.querySelector<HTMLButtonElement>("#close-modal")!.addEventListener("click", closeModal);
document.querySelector<HTMLButtonElement>("#cancel-modal")!.addEventListener("click", closeModal);

modal.addEventListener("click", (event: MouseEvent) => {
  if (event.target === modal) closeModal();
});

document.addEventListener("keydown", (event: KeyboardEvent) => {
  if (event.key === "Escape" && !modal.classList.contains("hidden")) closeModal();
});

form.addEventListener("submit", (event: SubmitEvent) => {
  event.preventDefault();
  if (!validateDueDate()) {
    dueDateInput.reportValidity();
    return;
  }

  const title = titleInput.value.trim();
  if (!title) {
    titleInput.setCustomValidity("Please enter a task title.");
    titleInput.reportValidity();
    return;
  }

  titleInput.setCustomValidity("");
  const updatedFields = {
    title,
    description: descriptionInput.value.trim(),
    priority: priorityInput.value as KanbanTaskPriority,
    dueDate: dueDateInput.value || null,
  };

  if (editingId) {
    const task = tasks.find((item) => item.id === editingId);
    if (task) Object.assign(task, updatedFields);
  } else {
    tasks.push({
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      taskNumber: nextTaskNumber++,
      ...updatedFields,
      status: "todo",
      createdAt: Date.now(),
    });
  }

  saveTasks();
  closeModal();
  render();
});

titleInput.addEventListener("input", () => titleInput.setCustomValidity(""));
descriptionInput.addEventListener("input", () => {
  descriptionCount.textContent = String(descriptionInput.value.length);
});
dueDateInput.addEventListener("input", () => validateDueDate());
dueDateInput.addEventListener("change", () => {
  if (!validateDueDate()) dueDateInput.reportValidity();
});

taskLists.forEach((list) => {
  list.addEventListener("click", (event: MouseEvent) => {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const button = target.closest<HTMLButtonElement>("button[data-action]");
    if (!button?.dataset.taskId) return;

    const task = tasks.find((item) => item.id === button.dataset.taskId);
    if (!task) return;

    if (button.dataset.action === "edit") openModal(task);
    else if (button.dataset.action === "delete") {
      tasks = tasks.filter((item) => item.id !== task.id);
      saveTasks();
      render();
    }
    else if (button.dataset.action === "move") {
      const newStatus = button.dataset.status;
      if (!isTaskStatus(newStatus)) return;
      task.status = newStatus;
      saveTasks();
      render();
    }
  });

  list.addEventListener("dragover", (event: DragEvent) => {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
  });

  list.addEventListener("drop", (event: DragEvent) => {
    event.preventDefault();
    const taskId = event.dataTransfer?.getData("text/plain") || draggedId;
    const task = tasks.find((item) => item.id === taskId);
    const targetStatus = list.dataset.status as TaskStatus;

    if (!task || !statuses.includes(targetStatus) || task.status === targetStatus) return;

    task.status = targetStatus;
    saveTasks();
    render();
  });
});

render();
