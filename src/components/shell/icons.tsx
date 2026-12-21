import { Trophy, Archive, CalendarRange, Clapperboard, FlaskConical, GraduationCap, ListChecks, Gamepad2, Bookmark, CalendarDays, CloudSun, Cpu, Flame, GitBranch, Mail, Newspaper, Search, Settings2, Shield, Sunrise, TrainFront, type LucideIcon } from "lucide-react";
import type { NavIcon } from "@/lib/nav";

export const NAV_ICONS: Record<NavIcon, LucideIcon> = {
  today: Sunrise,
  planning: CalendarDays,
  agenda: CalendarRange,
  tasks: ListChecks,
  school: GraduationCap,
  videos: Clapperboard,
  mails: Mail,
  weather: CloudSun,
  transport: TrainFront,
  news: Newspaper,
  tech: Cpu,
  psg: Shield,
  football: Trophy,
  shabbat: Flame,
  gaming: Gamepad2,
  innovation: FlaskConical,
  github: GitBranch,
  archives: Archive,
  search: Search,
  favorites: Bookmark,
  settings: Settings2,
};
