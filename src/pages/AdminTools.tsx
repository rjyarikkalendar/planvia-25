import MainNav from "@/components/MainNav";
import { BackfillPlacesCard } from "@/components/BackfillPlacesCard";
import { AuditPlaceImagesCard } from "@/components/AuditPlaceImagesCard";
import { NotifyReleaseCard } from "@/components/NotifyReleaseCard";
import { AppPromoStatsCard } from "@/components/AppPromoStatsCard";
import { SubscriptionCatalogCard } from "@/components/SubscriptionCatalogCard";
import { AdminSectionNav } from "@/components/AdminSectionNav";
import { UserAnalyticsCard } from "@/components/UserAnalyticsCard";

const AdminTools = () => (
  <div className="min-h-screen bg-background">
    <MainNav />
    <div className="container mx-auto py-8 px-4 max-w-5xl space-y-4">
      <AdminSectionNav />
      <UserAnalyticsCard />
      <BackfillPlacesCard />
      <AuditPlaceImagesCard />
      <NotifyReleaseCard />
      <AppPromoStatsCard />
      <SubscriptionCatalogCard />
    </div>
  </div>
);

export default AdminTools;
