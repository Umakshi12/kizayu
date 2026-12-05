export type Status = "Active" | "All good" | "Busy";

export interface PublicUser { id: string; name: string; username: string; avatarUrl: string | null; status: Status }
export interface Me extends PublicUser {
  email: string | null; phone: string | null; premium: boolean; age: number | null; gender: string | null;
  hasPassword: boolean; doctorId: string | null;
}

export interface Circle {
  id: string; name: string; type: "Family" | "Friends" | "Relatives" | "Direct"; inviteCode: string;
  members: (PublicUser & { role: string })[];
}

export interface Post {
  id: string; kind: "snap" | "checkin" | "activity"; caption: string | null; imageUrl: string | null; createdAt: string;
  author: PublicUser; circle: { id: string; name: string; type: string } | null;
  likeCount: number; commentCount: number; liked: boolean;
}
export interface Comment { id: string; text: string; createdAt: string; user: PublicUser }
export interface StoryGroup { author: PublicUser; stories: { id: string; imageUrl: string; createdAt: string }[] }

export interface Task {
  id: string; title: string; subtitle: string | null; icon: string; dueTime: string | null;
  targetCount: number; doneCount: number; done: boolean;
}
export interface Appointment { id: string; title: string; kind: "doctor" | "call" | "other"; startsAt: string }

export interface PulseEvent { id: string; kind: string; text: string; imageUrl: string | null; createdAt: string; user: PublicUser }
export interface Pulse { members: PublicUser[]; events: PulseEvent[]; summary: "all_good" | "needs_attention" }

export interface Vital { id: string; type: "heart_rate" | "bp" | "spo2"; value: string; unit: string; recordedAt: string }
export interface Medication { id: string; name: string; schedule: string; remindAt?: string | null; taken: boolean }
export interface HealthOverview {
  user: { id: string; name: string; age: number | null; gender: string | null; avatarUrl: string | null };
  vitals: Vital[]; medications: Medication[]; nextAppointment: Appointment | null;
}
export interface HealthRecord { id: string; type: string; title: string; notes: string | null; createdAt: string }

export interface Doctor { id: string; name: string; specialty: string; rating: number | null; reviews: number; phone: string | null; avatarUrl: string | null; hasAccount: boolean; linked?: boolean }
export interface DoctorDetail {
  doctor: Doctor; linked: boolean; canMessage: boolean; sharedWith: PublicUser[]; nextAppointment: Appointment | null;
  recordCounts: { type: string; _count: number }[];
}

export interface Game { id: string; title: string; tagline: string; icon: string }
export interface LeaderboardRow { rank: number; user: PublicUser; score: number }

export interface Message { id: string; circleId: string; text: string | null; imageUrl: string | null; audioUrl?: string | null; audioSec?: number | null; lat?: number | null; lng?: number | null; replyTo?: MessageReply | null; reactions?: Reaction[]; createdAt: string; user: PublicUser }

export interface SafetySettings { homeAlerts: boolean; sosAlert: boolean; shareJourney: boolean; sosRecording: boolean; homeLat: number | null; homeLng: number | null }
export interface SharedLocation { user: PublicUser; lat: number; lng: number; label: string | null; updatedAt: string; sharingUntil: string }

// ---- added: auth, notifications, premium, support, doctor messaging ----
export interface AuthMethods { email: boolean; phone: boolean; google: boolean; devCodes: boolean }
export interface AppNotification { id: string; kind: string; title: string; body: string; data: Record<string, string>; readAt: string | null; createdAt: string }
export interface Plan { id: "monthly" | "yearly"; title: string; priceLabel: string; days: number }
export interface PlansResponse { enabled: boolean; plans: Plan[]; features: { title: string; free: string; premium: string }[]; devPurchases: boolean }
export interface Subscription { id: string; plan: string; provider: string; status: "active" | "canceled"; expiresAt: string }
export interface PremiumStatus { premium: boolean; subscription: Subscription | null }
export interface SupportTicket { id: string; subject: string; message: string; status: string; createdAt: string }
export interface DoctorMessage { id: string; threadId: string; text: string; createdAt: string; sender: PublicUser }
export interface DoctorThreadSummary { id: string; patient: PublicUser; updatedAt: string; last: DoctorMessage | null; unread: number }
export interface DoctorThreadDetail { id: string; patient: PublicUser; linked: boolean; messages: DoctorMessage[] }
export interface PatientHealth {
  user: { id: string; name: string; age: number | null; gender: string | null; avatarUrl: string | null };
  vitals: Vital[]; medications: Medication[]; records: HealthRecord[];
}

// ---- shared lists + emergency card
export interface ListItem { id: string; text: string; done: boolean; addedById: string | null; doneById: string | null; createdAt: string }
export interface SharedList { id: string; circleId: string; title: string; icon: string; createdById: string | null; createdAt: string; items: ListItem[] }
export interface EmergencyInfo { bloodGroup: string; allergies: string; conditions: string; notes: string; contacts: SosContact[]; updatedAt: string | null }
export interface FamilyEmergency { user: PublicUser; info: EmergencyInfo }

// ---- SOS
export interface SosContact { id: string; name: string; relation: string; phone: string }
export interface SosEventInfo { id: string; link: string; startedAt: string; endedAt: string | null; lat: number | null; lng: number | null }
export interface SosStartResult extends SosEventInfo { reused: boolean; contacts: number; smsSent: number; smsConfigured?: boolean; notifiedPeople: number }
export interface SosActive { mine: SosEventInfo | null; others: (SosEventInfo & { user: PublicUser; clipCount: number })[] }

// ---- fitness
export interface Workout {
  id: string; userId: string; kind: "walk" | "run" | "cycle"; title: string | null; note: string | null; startedAt: string;
  durationSec: number; distanceM: number; calories: number; steps: number | null; shared: boolean;
}
export interface FeedWorkout extends Workout { user: PublicUser }
export interface WorkoutDetail extends FeedWorkout { route: [number, number][] }
export interface FitnessTotals { count: number; distanceM: number; durationSec: number; calories: number; steps: number }
export interface FitnessSummary { week: FitnessTotals; today: FitnessTotals; days: { date: string; distanceM: number }[] }
export interface LeaderRow { user: PublicUser; count: number; distanceM: number; durationSec: number; steps: number }

// ---- family hub
export interface HabitDay { date: string; count: number; done: boolean }
export interface Habit {
  id: string; title: string; icon: string; target: number; remindAt: string | null; days: string; dueToday: boolean;
  todayCount: number; doneToday: boolean; streak: number; best: number; last7: HabitDay[];
}
export interface CheckIn { id: string; dueAt: string; note: string | null; status: "active" | "safe" | "alerted"; createdAt: string }
export interface FamilyEvent {
  id: string; circleId: string; circleName: string; title: string; notes: string | null; kind: "event" | "birthday" | "anniversary";
  allDay: boolean; repeat: "none" | "yearly"; startsAt: string; createdById: string | null; myRsvp: "yes" | "maybe" | "no" | null;
  going: PublicUser[]; maybe: PublicUser[]; no: PublicUser[];
}
export interface ChallengeStanding { user: PublicUser; value: number; done: boolean }
export interface Challenge {
  id: string; title: string; metric: "distance" | "workouts"; target: number; startsAt: string; endsAt: string; createdById: string | null;
  active: boolean; standings: ChallengeStanding[]; mine: number;
}
export interface Badge { id: string; title: string; desc: string; icon: string; value: number; goal: number; earned: boolean }
export interface Chore { id: string; title: string; points: number; repeat: "once" | "daily" | "weekly"; assignee: PublicUser | null; myStatus: "pending" | "approved" | "rejected" | null; canDo: boolean }
export interface ChoreBoard {
  isOwner: boolean; chores: Chore[]; rewards: { id: string; title: string; cost: number }[];
  balances: { user: PublicUser; role: string; points: number }[]; myPoints: number;
  pending: { id: string; title: string; points: number; user: PublicUser | null; date: string }[];
  claims: { id: string; title: string; cost: number; user: PublicUser | null }[];
}
export interface AlbumSummary { id: string; title: string; count: number; cover: string | null; createdAt: string }
export interface AlbumDetail { id: string; title: string; createdById: string | null; photos: { id: string; url: string; caption: string | null; createdAt: string; by: PublicUser | null }[] }
export interface Memory { kind: "post" | "photo"; id: string; url: string; text: string | null; yearsAgo: number; by: string | null }
export type NotifyPrefs = Record<"chat" | "comments" | "events" | "care" | "nudges" | "fitness" | "chores" | "study" | "money", boolean>;

// ---- brain gym
export type BrainGame = "math" | "matrix" | "stroop" | "quant";
export interface BrainStats {
  totalXp: number; level: number; xpIntoLevel: number; xpForNext: number; streak: number; best: number;
  playedToday: boolean; todayXp: number; weekXp: number; bestScores: Record<BrainGame, number>; dailyDone: BrainGame[]; share: boolean;
}
export interface BrainDaily { date: string; seed: number; games: { game: BrainGame; done: boolean }[]; bonus: number }
export interface BrainResultReply { xp: number; bonus: number; capped: boolean; newBest: boolean; levelUp: boolean; streakStarted: boolean; stats: Omit<BrainStats, "share"> }
export interface BrainBoardRow { user: PublicUser; weekXp: number; streak: number; level: number; me: boolean }

// ---- student workspace
export interface Chapter { id: string; title: string; done: boolean }
export interface Subject {
  id: string; name: string; color: string; examDate: string | null; daysLeft: number | null; examPassed: boolean;
  done: number; total: number; percent: number; perWeek: number | null; chapters: Chapter[];
}
export interface Assignment {
  id: string; title: string; subjectId: string | null; subject: string | null; color: string | null; dueDate: string | null;
  priority: "low" | "normal" | "high"; done: boolean; doneAt: string | null; dueIn: number | null; overdue: boolean;
}
export interface TimetableSlot {
  id: string; title: string; subjectId: string | null; subject: string | null; color: string | null;
  weekday: number | null; date: string | null; startMin: number; endMin: number; note: string | null; repeats: boolean;
}
export interface StudyToday {
  date: string; slots: (TimetableSlot & { now: boolean; past: boolean })[]; assignments: Assignment[]; chaptersLeft: number;
}
export interface StudyNote {
  id: string; title: string; kind: "note" | "formula" | "link" | "file"; body: string; url: string | null;
  subjectId: string | null; subject: string | null; color: string | null; createdAt: string;
}

// ---- study buddy
export type BuddyMood = "energetic" | "chill" | "stressed" | "sleepy";
export interface BuddyMessage { id: string; role: "user" | "buddy"; text: string; mood: BuddyMood | null; source: "model" | "scripted" | "safety" | null; createdAt: string }
export interface BuddyState { messages: BuddyMessage[]; used: number; limit: number; mode: "model" | "scripted" }
export interface BuddyReply { user: BuddyMessage; buddy: BuddyMessage; used: number; limit: number }

// ---- Google Calendar meetings and reminder calls
export interface MeetingItem { id: string; title: string; startsAt: string; endsAt: string | null; allDay: boolean; location: string | null; link: string | null; notified: boolean; callState: string | null }
export interface ReminderCallItem { id: string; kind: "reminder" | "verify" | "test"; status: string; outcome: "answered" | "hung_up_early" | "declined" | "missed" | "failed" | null; durationSec: number | null; createdAt: string; meeting: string | null }
export interface MeetingsState {
  googleAvailable: boolean; callsAvailable: boolean; connected: boolean; email: string | null; lastSyncAt: string | null; needsReconnect: boolean;
  settings: { meetingAlerts: boolean; reminderCalls: boolean; phone: string | null; phoneVerified: boolean };
  meetings: MeetingItem[]; calls: ReminderCallItem[];
}

// ---- expenses
export type ExpenseCategory = "food" | "groceries" | "transport" | "fuel" | "shopping" | "bills" | "rent" | "health" | "education" | "entertainment" | "travel" | "personal" | "gifts" | "other";
export interface Expense { id: string; amount: number; category: ExpenseCategory; label: string; note: string; date: string; source: string; createdAt: string }
export interface ExpenseSummary {
  period: "week" | "month" | "year"; offset: number; from: string; to: string; total: number; previousTotal: number; count: number; perDay: number;
  categories: { category: ExpenseCategory; label: string; total: number; count: number; percent: number }[];
  series: { key: string; total: number }[]; biggest: Expense | null;
  limits: { category: string; label: string; limit: number; spent: number; percent: number; over: boolean }[];
  recent: Expense[];
}

// ---- daily check-in, repeating costs, split
export interface OkState { time: string | null; doneToday: boolean; lastDate: string | null }
export interface OkFamilyRow { user: PublicUser; time: string; doneToday: boolean; late: boolean }
export interface RecurringExpense { id: string; amount: number; category: ExpenseCategory; label: string; note: string; frequency: "weekly" | "monthly" | "yearly"; nextDate: string; active: boolean }
export interface SplitBoard {
  members: PublicUser[]; myNet: number;
  balances: { user: PublicUser; net: number }[];
  suggestions: { from: PublicUser; to: PublicUser; amount: number }[];
  bills: { id: string; title: string; amount: number; date: string; paidBy: PublicUser; createdById: string; myShare: number; people: number }[];
  settlements: { id: string; from: PublicUser; to: PublicUser; amount: number; createdAt: string }[];
}


// ---- food diary
export type Meal = "breakfast" | "lunch" | "dinner" | "snack";
export interface FoodItem { id: string; name: string; kcal: number; proteinG: number | null; carbsG: number | null; fatG: number | null; meal: Meal; date: string; estimated: boolean; createdAt: string }
export interface FoodTotals { kcal: number; proteinG: number; carbsG: number; fatG: number }
export interface FoodDay { date: string; items: FoodItem[]; totals: FoodTotals }
export interface FoodScan { configured: boolean; found: boolean; name?: string; kcal?: number; proteinG?: number | null; carbsG?: number | null; fatG?: number | null }

export interface FridgeItem { id: string; name: string; emoji: string; qty: string | null; addedOn: string; eatBy: string; status: "fresh" | "eaten" | "tossed"; daysLeft: number }
export interface Fridge { items: FridgeItem[]; eaten: number; tossed: number; shelf: { name: string; emoji: string; days: number }[] }

export interface SleepWeek { days: { date: string; minutes: number | null; quality: number | null }[]; avgMinutes: number | null; last: { date: string; minutes: number; quality: number | null } | null }
export interface Body { gender: string | null; heightCm: number | null; weightKg: number | null }

export interface MessageReply { id: string; text: string | null; imageUrl: string | null; audioUrl: string | null; lat: number | null; user: { id: string; name: string } }
export interface Reaction { userId: string; emoji: string }
export interface ChatSummary { circleId: string; unread: number; pinned: boolean; muted: boolean; last: { id: string; kind: "text" | "voice" | "photo" | "location"; text: string | null; createdAt: string; user: { id: string; name: string } } | null }
