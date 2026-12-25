import type { PermissionCheck } from "@agentic-hub/contracts";
import {
  BooksIcon,
  CpuIcon,
  HouseIcon,
  type Icon,
  PlugsConnectedIcon,
  RobotIcon,
  ShieldCheckIcon,
  UsersIcon,
  WrenchIcon
} from "@phosphor-icons/react";

import { ROUTES } from "@/shared/config/routes.ts";

export interface NavigationItem {
  label: string;
  to: string;
  icon: Icon;
  /** Shown only with this permission; everybody sees an item without one */
  permission?: PermissionCheck;
}

export interface NavigationGroup {
  label?: string;
  items: NavigationItem[];
}

export const NAVIGATION: NavigationGroup[] = [
  { items: [{ label: "Bosh sahifa", to: ROUTES.home, icon: HouseIcon }] },
  {
    label: "AI sozlamalari",
    items: [
      { label: "Agentlar", to: ROUTES.agents, icon: RobotIcon, permission: "AGENT_READ" },
      { label: "Bilim bazalari", to: ROUTES.knowledge, icon: BooksIcon, permission: "KNOWLEDGE_READ" },
      { label: "Toollar", to: ROUTES.tools, icon: WrenchIcon, permission: "TOOL_READ" },
      { label: "AI modellar", to: ROUTES.ai, icon: CpuIcon, permission: "AI_MODEL_READ" }
    ]
  },
  {
    label: "Boshqaruv",
    items: [
      { label: "Foydalanuvchilar", to: ROUTES.users, icon: UsersIcon, permission: "USER_READ" },
      { label: "Rollar", to: ROUTES.roles, icon: ShieldCheckIcon, permission: "ROLE_READ" },
      { label: "Integratsiyalar", to: ROUTES.integrations, icon: PlugsConnectedIcon, permission: "INTEGRATION_READ" }
    ]
  }
];
