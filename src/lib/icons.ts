import {
  ArrowLeftRight, Blocks, BarChart3, History, Boxes, Building2, CalendarCheck, CalendarRange, ClipboardList, Factory, FileClock, FileSignature, FolderKanban, Fingerprint, HardHat, LayoutDashboard, Library, Megaphone, MessagesSquare, PackageSearch, Network, PartyPopper, Plane,
  ListChecks, ReceiptIndianRupee, Repeat, ScrollText, Truck, Undo2, Warehouse, Settings, ShieldCheck, ShoppingCart, SlidersHorizontal, Store, SquareCheckBig, Timer, Users, Users2, Workflow, Wrench, Circle, type LucideIcon,
} from 'lucide-react';

const MAP: Record<string, LucideIcon> = {
  ArrowLeftRight, Blocks, BarChart3, History, Boxes, Building2, CalendarCheck, CalendarRange, ClipboardList, Factory, FileClock, FileSignature, FolderKanban, Fingerprint, HardHat, LayoutDashboard, Library, Megaphone, MessagesSquare, PackageSearch, Network, PartyPopper, Plane,
  ListChecks, ReceiptIndianRupee, Repeat, ScrollText, Truck, Undo2, Warehouse, Settings, ShieldCheck, ShoppingCart, SlidersHorizontal, Store, SquareCheckBig, Timer, Users, Users2, Workflow, Wrench,
};
/** Menu icons are named by the backend catalog; unknown names degrade to a dot instead of crashing. */
export const iconFor = (name?: string): LucideIcon => (name && MAP[name]) || Circle;
