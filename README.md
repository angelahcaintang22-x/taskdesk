# TaskDesk

A task management web app for a school office. Staff can create, assign, and track tasks such as document filing, maintenance requests, events, and meetings.

**Live URL:** https://taskdesk-six.vercel.app

## Features
- Sign up, login, and logout (Supabase Auth)
- Role-based access (admin and user)
- Full CRUD for tasks
- Search by title and filter by status
- Dashboard with task summary counts
- Responsive layout for desktop and mobile

## Tech Stack
- React + Vite
- Supabase (PostgreSQL, Auth, Row Level Security)
- React Router
- GitHub and Vercel

## Database
Main tables: `profiles`, `departments`, `categories`, `tasks`, `task_assignees` (M:N), `task_comments`.
The full schema is in `supabase/schema.sql`.

## Setup
1. Clone the repo:
   ```
   git clone https://github.com/angelahcaintang22-x/taskdesk.git
   cd taskdesk
   ```
2. Install packages:
   ```
   npm install
   ```
3. Create a `.env.local` file:
   ```
   VITE_SUPABASE_URL=your-supabase-url
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```
4. Run the app:
   ```
   npm run dev
   ```

## Screenshots
(Add screenshots here)

## Author
Angelah Caintang