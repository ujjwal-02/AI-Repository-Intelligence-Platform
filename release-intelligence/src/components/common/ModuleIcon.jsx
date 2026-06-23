import AccountBalanceIcon from "@mui/icons-material/AccountBalance";
import PaletteIcon from "@mui/icons-material/Palette";
import SchemaIcon from "@mui/icons-material/Schema";
import GavelIcon from "@mui/icons-material/Gavel";
import BusinessCenterIcon from "@mui/icons-material/BusinessCenter";
import FactCheckIcon from "@mui/icons-material/FactCheck";
import NotificationsActiveIcon from "@mui/icons-material/NotificationsActive";
import ShieldIcon from "@mui/icons-material/Shield";
import AssignmentIcon from "@mui/icons-material/Assignment";
import PriceChangeIcon from "@mui/icons-material/PriceChange";
import BuildIcon from "@mui/icons-material/Build";
import CodeIcon from "@mui/icons-material/Code";
import InventoryIcon from "@mui/icons-material/Inventory";
import DashboardIcon from "@mui/icons-material/Dashboard";

const ICON_MAP = {
  AccountBalance: AccountBalanceIcon,
  Palette: PaletteIcon,
  Schema: SchemaIcon,
  Gavel: GavelIcon,
  BusinessCenter: BusinessCenterIcon,
  FactCheck: FactCheckIcon,
  NotificationsActive: NotificationsActiveIcon,
  Shield: ShieldIcon,
  Assignment: AssignmentIcon,
  PriceChange: PriceChangeIcon,
  Build: BuildIcon,
  Code: CodeIcon,
  Inventory: InventoryIcon,
  Dashboard: DashboardIcon,
};

export default function ModuleIcon({ name, sx, ...props }) {
  const Icon = ICON_MAP[name];
  if (!Icon) return null;
  return <Icon sx={sx} {...props} />;
}