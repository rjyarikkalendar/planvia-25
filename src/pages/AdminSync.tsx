import { SyncGeodataButton } from "@/components/SyncGeodataButton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const AdminSync = () => {
  return (
    <div className="container mx-auto py-8 px-4">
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
    </div>
  );
};

export default AdminSync;
