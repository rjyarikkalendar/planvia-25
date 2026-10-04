import { SyncGeodataButton } from "@/components/SyncGeodataButton";
import { LiveGenerationStatus } from "@/components/LiveGenerationStatus";
import { LiveCitySyncStatus } from "@/components/LiveCitySyncStatus";
import CityCountsCard from "@/components/CityCountsCard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const AdminSync = () => {
  return (
    <div className="container mx-auto py-8 px-4 space-y-4">
      <LiveGenerationStatus />
      <LiveCitySyncStatus />
      <Card>
        <CardHeader>
          <CardTitle>Синхронизация геоданных</CardTitle>
          <CardDescription>
            Административная панель для синхронизации данных из Oxilor API
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SyncGeodataButton />
        </CardContent>
      </Card>
      <CityCountsCard />
    </div>
  );
};

export default AdminSync;
