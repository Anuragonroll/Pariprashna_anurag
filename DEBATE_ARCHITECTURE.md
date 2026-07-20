# Śāstrārtha Debate Feature — Complete Architecture Document

> **Project:** Hindu Q&A Platform  
> **Feature:** Śāstrārtha — Structured Scriptural Debates  
> **Document Version:** 1.0  
> **Date:** July 20, 2026

---

## Table of Contents

1. [Overview](#1-overview)
2. [Data Models (Backend)](#2-data-models-backend)
3. [API Routes (Backend)](#3-api-routes-backend)
4. [Frontend Pages (Client)](#4-frontend-pages-client)
5. [Frontend Components](#5-frontend-components)
6. [Integration with Existing Codebase](#6-integration-with-existing-codebase)
7. [Debate Lifecycle (State Machine)](#7-debate-lifecycle-state-machine)
8. [Notification System](#8-notification-system)
9. [Shloka Reference Resolution](#9-shloka-reference-resolution)
10. [Security & Authorization](#10-security--authorization)
11. [File Inventory](#11-file-inventory)
12. [Data Flow Diagrams](#12-data-flow-diagrams)

---

## 1. Overview

The **Śāstrārtha** feature adds a formal, structured debate system to the Hindu Q&A platform. Unlike standard Q&A forums, debates follow a strict format:

- **Government** side (proposition) vs. **Opposition** side (opposition)
- Threaded, point-by-point arguments with recursive counterpoints
- Judging by impartial Gurus
- Citations to śāstra (scripture) via shloka auto-detection

### Key Concepts

| Term | Meaning |
|------|---------|
| **Śāstrārtha** | Sanskrit: structured scriptural debate |
| **Motion** | The single, clear statement being debated |
| **Government** | The side arguing *for* the motion |
| **Opposition** | The side arguing *against* the motion |
| **Point** | A single argument (root level) |
| **Counterpoint** | A reply to an existing point (nested) |
| **Judge** | An impartial Guru who evaluates the debate |

---

## 2. Data Models (Backend)

### 2.1 Debate Model

**File:** `server/models/Debate.js`

```javascript
{
  title:          String (required, max 200)     // Debate title
  motion:         String (required, max 500)     // The motion being debated
  description:    String (max 2000)              // Context & background
  notes:          String (max 2000)              // Private notes for admin
  createdBy:      ObjectId → User               // Creator (Guru)
  status:         String (enum)                  // Debate lifecycle state
  governmentParticipants: [ObjectId → User]     // Gurus on Government side
  oppositionParticipants: [ObjectId → User]     // Gurus on Opposition side
  judges:         [ObjectId → User]             // Assigned judges
  winner:         String (enum: government|opposition|null)
  finalRemarks:   String (max 3000)             // Judge's final remarks
  lockedAt:       Date                          // When debate locked
  completedAt:    Date                          // When debate completed
  createdAt:      Date                          // Auto timestamp
  updatedAt:      Date                          // Auto-updated timestamp
}
```

**Status Enum:** `pending → open → active → judging → completed` (or `rejected`)

**Indexes:**
- `{ status: 1, createdAt: -1 }` — Fast filtered listing
- `{ createdBy: 1 }` — Creator's debates
- `{ governmentParticipants: 1 }` — Side membership queries
- `{ oppositionParticipants: 1 }` — Side membership queries

### 2.2 DebatePoint Model

**File:** `server/models/DebatePoint.js`

```javascript
{
  debateId:        ObjectId → Debate            // Parent debate
  parentPointId:   ObjectId → DebatePoint|null  // Parent point (null = root)
  side:            String (government|opposition) // Which side authored
  authorId:        ObjectId → User              // Author (Guru)
  title:           String (max 300)             // Point title (root points only)
  content:         String (required, max 10000) // Argument content
  shlokaReferences: [{
    raw, book, chapter, verse, canto, part,
    mantra, sanskrit, iast, translation,
    purport, url, label
  }]                                            // Auto-resolved shloka refs
  createdAt:       Date
  updatedAt:       Date
}
```

**Key Design:** `parentPointId` enables threaded/recursive replies.  
`parentPointId: null` = root point (top-level argument).  
Non-null = reply/counterpoint.

**Index:** `{ debateId: 1, parentPointId: 1, createdAt: 1 }`

### 2.3 DebateComment Model

**File:** `server/models/DebateComment.js`

```javascript
{
  debateId:  ObjectId → Debate                 // Parent debate
  userId:    ObjectId → User                   // Commenter (any user)
  comment:   String (required, max 5000)       // Comment text
  createdAt: Date
}
```

**Purpose:** Community discussion *around* a debate (not formal argumentation).

**Index:** `{ debateId: 1, createdAt: -1 }`

---

## 3. API Routes (Backend)

**File:** `server/routes/debates.js`  
**Mount point:** `server/index.js` → `app.use('/api/debates', require('./routes/debates'));`

### 3.1 Route Table

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/api/debates` | Public | List debates (filterable by status, sortable, paginated) |
| `POST` | `/api/debates` | Guru | Create a new debate proposal |
| `GET` | `/api/debates/:id` | Public | Get single debate with participant counts |
| `PUT` | `/api/debates/:id/approve` | Admin | Approve or reject a pending debate |
| `POST` | `/api/debates/:id/join` | Guru | Join a debate as Government or Opposition |
| `POST` | `/api/debates/:id/points` | Guru | Add a root-level argument point |
| `GET` | `/api/debates/:id/points` | Public | Get all points (threaded tree structure) |
| `POST` | `/api/debates/:id/points/:pointId/reply` | Guru | Reply to a point (opposite side only) |
| `POST` | `/api/debates/:id/judges` | Admin | Assign judges and move to judging phase |
| `POST` | `/api/debates/:id/winner` | Admin | Declare winner and complete debate |
| `POST` | `/api/debates/:id/comments` | Auth (any) | Add community comment |
| `GET` | `/api/debates/:id/comments` | Public | Get community comments |
| `GET` | `/api/debates/pending/all` | Auth | Get pending/rejected debates |
| `GET` | `/api/debates/my/participations` | Auth | Get user's debates |

### 3.2 Route Logic Details

**List Debates (`GET /`)**:
- Supports `?status=`, `?page=`, `?limit=`, `?sort=` query params
- Default shows: `open`, `active`, `judging`, `completed` (public-facing)
- `pending` debates are hidden from public listing
- Populates: `createdBy`, `governmentParticipants`, `oppositionParticipants`, `judges`

**Create Debate (`POST /`)**:
- Requires Guru role (`guruAuth` middleware)
- Validates title and motion are non-empty
- Saves with status `pending`
- Notifies all admin users about the new proposal

**Approve/Reject (`PUT /:id/approve`)**:
- Admin only
- If approved → status changes to `open`; notifies all Gurus
- If rejected → status changes to `rejected`; notifies creator

**Join Debate (`POST /:id/join`)**:
- Guru only; debate must be `open`
- Validates user hasn't already joined
- Prevents joining both sides
- If both sides have ≥1 participant → status auto-changes to `active`

**Add Point (`POST /:id/points`)**:
- Guru must be on the side they're posting for
- Debate must be `open` or `active`
- Auto-resolves shloka references from content (e.g., `@BG 3.4`)
- Notifies participants on the opposite side

**Reply to Point (`POST /:id/points/:pointId/reply`)**:
- Guru must be on *opposite* side of the parent point
- Creates a `DebatePoint` with `parentPointId` set
- Auto-resolves shloka references
- Notifies the parent point author

**Get Points (`GET /:id/points`)**:
- Fetches all points flat, then assembles into a threaded tree in-memory
- Returns: `governmentPoints[]`, `oppositionPoints[]`, `allThreaded[]`
- Each point has a `replies` array of nested counterpoints

**Assign Judges (`POST /:id/judges`)**:
- Admin only
- Validates each judge is Guru/Acharya, not participating, not creator
- Sets debate status to `judging`
- Notifies judges and all participants

**Declare Winner (`POST /:id/winner`)**:
- Admin only; debate must be `judging`
- Sets `winner`, `finalRemarks`, `status='completed'`, `completedAt`, `lockedAt`
- Notifies all participants and judges

---

## 4. Frontend Pages (Client)

### 4.1 Debates List Page

**File:** `client/src/pages/Debates.js`  
**Route:** `/debates`

**Features:**
- Lists all public debates with status badges
- Filter tabs by status (All, Open, Active, Judging, Completed)
- Sort by newest/oldest
- "Propose Debate" button (visible only to Gurus)
- Empty state with CTA for Gurus
- Each card shows: title, motion excerpt, participants count, creation date
- Info section explaining Śāstrārtha

**State Management:**
```javascript
[debates, setDebates]          // Array of debate objects
[loading, setLoading]          // Loading state
[statusFilter, setStatusFilter] // Active filter tab
[sort, setSort]                // Sort order
```

**API Calls:**
- `GET /debates?status=&sort=` — Fetches debates on mount and filter change

### 4.2 Debate Detail Page

**File:** `client/src/pages/DebateDetail.js`  
**Route:** `/debates/:id`

**Features:**
- Full debate header with title, motion, description, status badge
- Participant display (Government, Opposition, Judges, Creator)
- Join debate buttons (Gurus only, when status = open)
- Add root point form (participants only, status = open/active)
- Threaded point display (Government vs Opposition columns)
- Reply-to-point functionality (opposite side only)
- Community comments section (any logged-in user)
- Admin controls: Assign Judges modal, Declare Winner modal
- Winner announcement banner with final remarks

**Key State:**
```javascript
[debate, setDebate]                      // Full debate data
[governmentPoints, setGovernmentPoints]  // Government side points (threaded)
[oppositionPoints, setOppositionPoints]  // Opposition side points (threaded)
[comments, setComments]                  // Community comments
[joinSide, setJoinSide]                  // Which side to join
[showAddPoint, setShowAddPoint]          // Toggle add point form
[newPoint, setNewPoint]                  // Form state
[showJudgeModal, setShowJudgeModal]      // Judge assignment modal
[showWinnerModal, setShowWinnerModal]    // Winner declaration modal
```

**Computed Values:**
```javascript
const currentUserSide = // 'government' | 'opposition' | null
const canJoin = debate?.status === 'open' && !isParticipant && isGuru()
const canAddPoint = (isOnGov || isOnOpp) && ['open', 'active'].includes(debate.status)
```

**Threaded Point Display:**

The `ThreadedPoint` component recursively renders points:
```
Root Point (Government)
├── Reply (Opposition)
│   ├── Counter-reply (Government)
│   └── Counter-reply (Government)
└── Reply (Opposition)
    └── Counter-reply (Government)
```

Each point shows: side badge, author, date, title, content (with rendered shloka references), and a "Reply" button for the opposite side.

**Lifecycle of fetching:** All data fetched in parallel on mount:
```javascript
const [debateRes, pointsRes, commentsRes] = await Promise.all([
  api.get(`/debates/${id}`),
  api.get(`/debates/${id}/points`),
  api.get(`/debates/${id}/comments`)
]);
```

### 4.3 Create Debate Page

**File:** `client/src/pages/CreateDebate.js`  
**Route:** `/debates/create`

**Features:**
- Form with: Title (required), Motion (required), Description, Private Notes
- Client-side validation
- Character counters for each field
- Redirects non-Gurus to `/debates`
- Submit → `POST /debates` → navigates to `/debates/:id` on success
- Guidelines section explaining how to write good motions

**Form Fields:**
| Field | Type | Max | Required |
|-------|------|-----|----------|
| Title | text | 200 | Yes |
| Motion | textarea (2 rows) | 500 | Yes |
| Description | textarea (4 rows) | 2000 | No |
| Notes | textarea (2 rows) | 2000 | No |

**Validation:**
```javascript
if (!form.title.trim()) errs.title = 'Title is required';
if (!form.motion.trim()) errs.motion = 'Motion is required';
// length validations
```

### 4.4 Route Setup (App.js)

```javascript
<Route path="/debates" element={<Debates />} />
<Route path="/debates/create" element={<CreateDebate />} />
<Route path="/debates/:id" element={<DebateDetail />} />
```

### 4.5 Navbar Integration

**File:** `client/src/components/Navbar.js`

The Navbar includes a "Debate" link at line 43 and 96 (mobile/desktop nav).

---

## 5. Frontend Components

### 5.1 ThreadedPoint Component

**File:** Inside `DebateDetail.js`

A recursive component that renders a single debate point and its replies.

**Props:**
```javascript
{
  point:            Object   // { _id, side, authorId, title, content, shlokaReferences, replies[] }
  isNested:         Boolean  // Is this a nested reply (indented)?
  onReply:          Function // Callback for submitting a reply
  currentUserSide:  String   // 'government' | 'opposition' | null
  canReply:         Boolean  // Can current user reply?
  debateStatus:     String   // Current debate status
}
```

**Features:**
- Collapsible reply threads
- Inline reply form with `ShlokaAutocomplete`
- Side-specific styling (blue border = Government, red border = Opposition)
- Renders shloka references via `AnswerBodyWithShlokas` component

### 5.2 CommunityComments Component

**File:** Inside `DebateDetail.js`

Renders a scrollable list of community comments with a post form.

**Features:**
- Requires login to post (shows login link if not authenticated)
- Empty state messaging
- Avatar initials for comment authors
- Loading states and disabled buttons during submission

### 5.3 Shared Components Used

| Component | File | Usage in Debates |
|-----------|------|------------------|
| `ShlokaAutocomplete` | `components/ShlokaAutocomplete.js` | Point/reply content input with `@BG 3.4` auto-complete |
| `AnswerBodyWithShlokas` | `components/AnswerBodyWithShlokas.js` | Renders points with embedded shloka tooltips |
| `useAuth` (hook) | `context/AuthContext.js` | Role checks (`isGuru()`, `isAdmin()`, `user`) |
| `api` (axios instance) | `utils/api.js` | All API calls with auto JWT injection |
| `react-hot-toast` | external | Toast notifications for all actions |
| `react-icons/fi` | external | Iconography throughout |

---

## 6. Integration with Existing Codebase

### 6.1 New Files Created

```
hindu-qna/
├── server/
│   ├── models/
│   │   ├── Debate.js          ← NEW
│   │   ├── DebatePoint.js     ← NEW
│   │   └── DebateComment.js   ← NEW
│   └── routes/
│       └── debates.js         ← NEW
└── client/
    └── src/
        └── pages/
            ├── Debates.js      ← NEW
            ├── DebateDetail.js ← NEW
            └── CreateDebate.js ← NEW
```

### 6.2 Modified Files

| File | Change |
|------|--------|
| `server/models/Notification.js` | Added debate notification types: `debate_approved`, `debate_rejected`, `new_debate`, `debate_judging`, `new_counterpoint`, `new_reply`, `winner_announced`, `joined_government`, `joined_opposition`; added `debateId` field |
| `server/index.js` | Added `app.use('/api/debates', require('./routes/debates'));` |
| `client/src/App.js` | Added 3 new routes: `/debates`, `/debates/create`, `/debates/:id` |
| `client/src/components/Navbar.js` | Added "Debate" navigation link |

### 6.3 Notification Types Added

In `Notification.js` model:
```javascript
type: {
  type: String,
  enum: [
    // ... existing types ...
    'debate_approved',
    'debate_rejected',
    'new_debate',
    'debate_judging',
    // ... dynamically used in routes:
    // 'new_counterpoint', 'new_reply', 'winner_announced',
    // 'joined_government', 'joined_opposition'
  ]
},
debateId: {
  type: mongoose.Schema.Types.ObjectId,
  ref: 'Debate'
}
```

---

## 7. Debate Lifecycle (State Machine)

```
                    ┌──────────┐
                    │  PENDING │  (created by Guru, awaiting admin)
                    └────┬─────┘
                         │
              ┌──────────┴──────────┐
              ▼                     ▼
        ┌──────────┐         ┌────────────┐
        │   OPEN   │         │  REJECTED  │  (admin rejects)
        └────┬─────┘         └────────────┘
             │  (Gurus join sides)
             ▼
        ┌──────────┐
        │  ACTIVE  │  (both sides have ≥1 participant)
        └────┬─────┘
             │  (admin assigns judges)
             ▼
        ┌──────────┐
        │ JUDGING  │  (no new arguments accepted)
        └────┬─────┘
             │  (admin declares winner)
             ▼
        ┌─────────────┐
        │  COMPLETED  │  (final, locked, winner announced)
        └─────────────┘
```

**Transition Rules:**

| From | To | Trigger | Who |
|------|----|---------|-----|
| `pending` | `open` | Approve | Admin |
| `pending` | `rejected` | Reject | Admin |
| `open` | `active` | Auto when both sides have ≥1 participant | System |
| `active` | `judging` | Assign judges | Admin |
| `judging` | `completed` | Declare winner | Admin |

**Locked States:** When `status === 'completed'`, no new points or replies can be added. The `lockedAt` timestamp is recorded.

**Participant Rules:**
- Creator CAN join as a participant
- Admin CANNOT join (but can manage)
- Gurus can only join one side
- Judges cannot be participants or creator

---

## 8. Notification System

The debate feature sends notifications at key lifecycle events:

| Event | Recipients | Type |
|-------|-----------|------|
| New debate proposed | All admins | `new_debate` |
| Debate approved | Creator + all Gurus | `debate_approved` |
| Debate rejected | Creator | `debate_rejected` |
| Guru joins a side | Opposite side + creator | `joined_government` / `joined_opposition` |
| New point added | Opposite side participants | `new_counterpoint` |
| Reply to point | Parent point author + same-side participants | `new_reply` |
| Judges assigned | Judges + all participants | `debate_judging` |
| Winner declared | All participants + judges | `winner_announced` |

**Helper Functions:**
```javascript
notify(userId, type, message, debateId)     // Single user notification
notifyAllGurus(type, message, debateId)      // Broadcast to all Gurus
```

---

## 9. Shloka Reference Resolution

When a Guru adds a point or reply, the backend automatically scans the content for shloka references (e.g., `@BG 3.4`, `@SB 1.2.3`) using:

```javascript
const { resolveShlokaReferences } = require('../utils/shlokaRef');
const shlokaReferences = await resolveShlokaReferences(content.trim());
```

This produces structured reference objects:
```javascript
{
  raw: "@BG 3.4",
  book: "BG",
  chapter: 3,
  verse: 4,
  sanskrit: "...",     // Original Sanskrit
  iast: "...",         // IAST transliteration
  translation: "...",  // English translation
  url: "..."           // Link to verse
}
```

These are stored in `DebatePoint.shlokaReferences` and rendered in the UI via the `AnswerBodyWithShlokas` component with tooltips and popovers.

---

## 10. Security & Authorization

### 10.1 Middleware Protection

Each route uses specific middleware from `server/middleware/auth.js`:

| Middleware | Grants Access To |
|-----------|-----------------|
| `auth` | Any authenticated user |
| `guruAuth` | Users with role `guru` or `acharya` |
| `adminAuth` | Users with role `admin` |

### 10.2 Authorization Rules

| Action | Who Can Do It |
|--------|---------------|
| Create debate | Guru/Acharya |
| Approve/reject | Admin |
| Join debate | Guru/Acharya (not already joined) |
| Add root point | Participant on the same side (debate must be open/active) |
| Reply to point | Participant on the *opposite* side |
| Assign judges | Admin |
| Declare winner | Admin |
| Comment | Any authenticated user |
| View debates | Public (all users) |

### 10.3 Business Logic Guards

- Can't join a debate that isn't `open`
- Can't add points if not on the correct side
- Can't reply to points from your own side (must be opposite)
- Admin cannot be a participant
- Judges cannot be participants or creators
- Can't modify after `completed`

---

## 11. File Inventory

### Backend (6 files)

| File | Lines (approx) | Purpose |
|------|-------|---------|
| `server/models/Debate.js` | 80 | Debate schema with status, participants, winner logic |
| `server/models/DebatePoint.js` | 69 | Argument point schema with threading |
| `server/models/DebateComment.js` | 29 | Community comment schema |
| `server/routes/debates.js` | ~450 | All 14 API endpoints with full business logic |
| `server/models/Notification.js` | Modified | Added debate notification types + `debateId` field |
| `server/index.js` | Modified | Added `/api/debates` route mount |

### Frontend (4 files)

| File | Lines (approx) | Purpose |
|------|-------|---------|
| `client/src/pages/Debates.js` | ~200 | Debate listing page with filters |
| `client/src/pages/DebateDetail.js` | ~500 | Full debate detail with threaded points, join, admin controls |
| `client/src/pages/CreateDebate.js` | ~220 | Debate proposal creation form |
| `client/src/App.js` | Modified | Added 3 debate routes |
| `client/src/components/Navbar.js` | Modified | Added "Debate" nav link |

---

## 12. Data Flow Diagrams

### 12.1 Creating a Debate

```
User (Guru)             Frontend                  Backend                  Database
    │                       │                        │                       │
    │  Fill form & submit   │                        │                       │
    │──────────────────────►│                        │                       │
    │                       │  POST /debates          │                       │
    │                       │──────────────────────►│                       │
    │                       │                        │  Validate Guru role   │
    │                       │                        │  Create Debate doc    │
    │                       │                        │──────────────────────►│
    │                       │                        │  status: 'pending'    │
    │                       │                        │◄──────────────────────│
    │                       │                        │  Notify admins        │
    │                       │  { debate }            │                       │
    │                       │◄──────────────────────│                       │
    │  Navigate to /debates/:id                     │                       │
    │◄──────────────────────│                        │                       │
```

### 12.2 Adding a Point with Counterpoints

```
Participant (Govt)       Frontend                  Backend                  Database
    │                       │                        │                       │
    │  Write point + @BG 3.4                        │                       │
    │──────────────────────►│                        │                       │
    │                       │  POST /debates/:id/points                    │
    │                       │──────────────────────►│                       │
    │                       │                        │  Validate side       │
    │                       │                        │  Resolve @BG 3.4     │
    │                       │                        │  Create DebatePoint  │
    │                       │                        │──────────────────────►│
    │                       │                        │  parentPointId: null │
    │                       │                        │  side: 'government'  │
    │                       │                        │◄──────────────────────│
    │                       │                        │  Notify Opposition   │
    │                       │  { point }             │                       │
    │                       │◄──────────────────────│                       │
    │                       │                        │                       │
    │  [Later, Opposition replies]                  │                       │
    │                       │                        │                       │
Opponent (Opp)             │                        │                       │
    │                       │                        │                       │
    │  Reply to point       │                        │                       │
    │──────────────────────►│                        │                       │
    │                       │  POST /points/:id/reply                       │
    │                       │──────────────────────►│                       │
    │                       │                        │  Validate opposite   │
    │                       │                        │  Create DebatePoint  │
    │                       │                        │──────────────────────►│
    │                       │                        │  parentPointId: set  │
    │                       │                        │  side: 'opposition'  │
    │                       │                        │◄──────────────────────│
    │                       │                        │  Notify Govt author  │
```

### 12.3 Threaded Points Assembly

```
Database query: findAll { debateId }
         │
         ▼
    Flat array of points
         │
         ▼
    Build pointMap: { [_id]: { ...point, replies: [] } }
         │
         ▼
    For each point:
      ├─ parentPointId === null  →  push to rootPoints[]
      └─ parentPointId !== null  →  push to parent.replies[]
         │
         ▼
    Return:
    {
      governmentPoints: rootPoints.filter(side === 'government'),
      oppositionPoints: rootPoints.filter(side === 'opposition'),
      allThreaded: rootPoints
    }
         │
         ▼
    Frontend renders:
    Government Column          Opposition Column
    ├─ Point 1                 ├─ Point A
    │  ├─ Reply (Opp)          │  ├─ Reply (Govt)
    │  │  └─ Rebuttal (Govt)   │  │  └─ Rebuttal (Opp)
    │  └─ Reply (Opp)          │  └─ Reply (Govt)
    └─ Point 2                 └─ Point B
```

---

## Appendix: Key Design Decisions

1. **Separate Comment model** — Community discussion is separate from formal debate points to maintain the integrity of structured argumentation.

2. **Threaded points via parentPointId** — Using a single `parentPointId` field rather than nested subdocuments allows for efficient queries and unlimited nesting depth.

3. **In-memory tree assembly** — Points are fetched flat and assembled into a tree on the backend. This is efficient for the typical debate size (< 100 points per debate).

4. **Auto shloka resolution** — Shloka references are resolved at write-time and stored with the point, avoiding repeated API calls on read.

5. **Status state machine** — The strict `pending → open → active → judging → completed` flow ensures debates proceed in an orderly fashion with clear boundaries at each phase.

6. **Side symmetry** — Government and Opposition are treated identically in code, with the `side` field determining display styling and reply permissions.

---

> **End of Architecture Document**  
> For implementation details, refer to the individual source files listed in Section 11.
