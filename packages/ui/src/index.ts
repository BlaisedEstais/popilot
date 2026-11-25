/**
 * @popilot/ui, the design system of POpilot (V2). Import the styles once per app, after
 * Tailwind (`@import "@popilot/ui/theme.css";`), then the components from here. Usage, rules and
 * the page that shows them all: `packages/ui/README.md` and the style guide (`apps/shell`, guide).
 */

export {
  AreaChart,
  BarChart,
  DonutChart,
  readChartTheme,
  type Series,
  type Slice,
  Sparkline,
} from './charts/charts.tsx';
export {
  AppShell,
  PageHeader,
  Section,
  Sidebar,
  SidebarFooter,
  SidebarHeader,
  SidebarItem,
  SidebarNav,
  SidebarSection,
  SidebarToggle,
  useSidebarCollapsed,
  useSidebarFold,
} from './components/app-shell.tsx';
export { Avatar, AvatarStack } from './components/avatar.tsx';
export {
  AgentBadge,
  Badge,
  type BadgeProps,
  badgeVariants,
  ChannelBadge,
  Dot,
  type ItemStatus,
  type Moscow,
  type Plan,
  PlanBadge,
  PriorityBadge,
  StatusBadge,
} from './components/badge.tsx';
export { Button, type ButtonProps, buttonVariants } from './components/button.tsx';
export {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  type CardProps,
  CardTitle,
  cardVariants,
} from './components/card.tsx';
export {
  Comment,
  CommentComposer,
  type CommentData,
  CommentThread,
} from './components/comment-thread.tsx';
export {
  type DiffChange,
  DiffSummary,
  DiffView,
  InlineDiff,
  Why,
} from './components/diff-view.tsx';
export { EmptyState } from './components/empty-state.tsx';
export { Kpi } from './components/kpi.tsx';
export { Logo, LogoMark } from './components/logo.tsx';
export {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
} from './components/menu.tsx';
export {
  type Hue,
  IconChip,
  Kbd,
  KeyValues,
  Mono,
  Separator,
  Skeleton,
} from './components/misc.tsx';
export { NotFound } from './components/not-found.tsx';
export { BudgetMeter, Progress, SegmentedProgress } from './components/progress.tsx';
export { ShellLink, useBrowserBridge } from './components/shell-link.tsx';
export { SidePeek, SidePeekPane, SidePeekPanel } from './components/side-peek.tsx';
export { Table, TableFrame, TBody, Td, THead, Th, Tr } from './components/table.tsx';
export { Tabs, TabsContent, TabsList, TabsTrigger, Tip, TipProvider } from './components/tabs.tsx';
export {
  LiveTimeline,
  type StepStatus,
  TimelineRun,
  type TimelineRunData,
  TimelineStep,
  type TimelineStepData,
} from './components/timeline.tsx';
export { agentToast, Toaster, toast } from './components/toast.tsx';
export { ToolIcon } from './components/tool-icon.tsx';
export { ValidateButton, ValidateGroupButton } from './components/validate.tsx';
export { Verbatim } from './components/verbatim.tsx';
export { cn } from './lib/cn.ts';
export * from './lib/format.ts';
export { uniqueKeys } from './lib/unique-keys.ts';
export { type DiffPart, diffStats, wordDiff } from './lib/word-diff.ts';
export * from './tools.ts';
