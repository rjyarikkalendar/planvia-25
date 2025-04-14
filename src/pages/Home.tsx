
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Link, useNavigate } from "react-router-dom";
import { Plane, Map, Plus, Trash2, Edit, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import Header from "@/components/Header";
import DestinationCard from "@/components/DestinationCard";
import { useLanguage } from "@/i18n";
import { api } from "@/api";
import { TripPlan } from "@/hooks/useTripPlan";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

// International destinations data
const internationalDestinations = [
  { 
    id: "11111111-1111-1111-1111-111111111111", 
    nameKey: {
      en: "Paris",
      es: "París",
      ru: "Париж"
    }, 
    image: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?q=80&w=2073&auto=format&fit=crop" 
  },
  { 
    id: "22222222-2222-2222-2222-222222222222", 
    nameKey: {
      en: "Barcelona",
      es: "Barcelona",
      ru: "Барселона"
    }, 
    image: "https://images.unsplash.com/photo-1583422409516-2895a77efded?q=80&w=2070&auto=format&fit=crop" 
  },
  { 
    id: "33333333-3333-3333-3333-333333333333", 
    nameKey: {
      en: "Tokyo",
      es: "Tokio",
      ru: "Токио"
    }, 
    image: "https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?q=80&w=1988&auto=format&fit=crop" 
  },
  { 
    id: "44444444-4444-4444-4444-444444444444", 
    nameKey: {
      en: "New York",
      es: "Nueva York",
      ru: "Нью-Йорк"
    }, 
    image: "https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?q=80&w=2070&auto=format&fit=crop" 
  },
  { 
    id: "55555555-5555-5555-5555-555555555555", 
    nameKey: {
      en: "Rome",
      es: "Roma",
      ru: "Рим"
    }, 
    image: "https://images.unsplash.com/photo-1552832230-c0197dd311b5?q=80&w=1996&auto=format&fit=crop" 
  },
  { 
    id: "66666666-6666-6666-6666-666666666666", 
    nameKey: {
      en: "Istanbul",
      es: "Estambul",
      ru: "Стамбул"
    }, 
    image: "https://images.unsplash.com/photo-1527838832700-5059252407fa?q=80&w=1998&auto=format&fit=crop" 
  },
  { 
    id: "77777777-7777-7777-7777-777777777777", 
    nameKey: {
      en: "Bangkok",
      es: "Bangkok",
      ru: "Бангкок"
    }, 
    image: "https://images.unsplash.com/photo-1563492065599-3520f775eeed?q=80&w=2074&auto=format&fit=crop" 
  },
  { 
    id: "88888888-8888-8888-8888-888888888888", 
    nameKey: {
      en: "London",
      es: "Londres",
      ru: "Лондон"
    }, 
    image: "https://images.unsplash.com/photo-1505761671935-60b3a7427bad?q=80&w=2070&auto=format&fit=crop" 
  },
];

const Home = () => {
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const [shuffledDestinations, setShuffledDestinations] = useState(internationalDestinations);
  const [tripPlans, setTripPlans] = useState<TripPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newPlanName, setNewPlanName] = useState("");
  const [newPlanDescription, setNewPlanDescription] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<TripPlan | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);

  // Shuffle destinations for more dynamic display
  useEffect(() => {
    const shuffled = [...internationalDestinations].sort(() => Math.random() - 0.5);
    setShuffledDestinations(shuffled);
  }, []);

  // Получение списка планов поездок
  useEffect(() => {
    const fetchTripPlans = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await api.tripPlans.getAll();
        
        if (response.success && response.data) {
          setTripPlans(response.data);
        } else {
          setError(response.error || t('errorLoadingPlans'));
          toast.error(response.error || t('errorLoadingPlans'));
        }
      } catch (err) {
        console.error('Error fetching trip plans:', err);
        setError(t('errorLoadingPlans'));
        toast.error(t('errorLoadingPlans'));
      } finally {
        setIsLoading(false);
      }
    };

    fetchTripPlans();
  }, [t]);

  // Создание нового плана поездки
  const handleCreatePlan = async () => {
    if (!newPlanName.trim()) {
      toast.error(t('planNameRequired'));
      return;
    }

    setIsCreating(true);
    try {
      const response = await api.tripPlans.create({
        name: newPlanName.trim(),
        description: newPlanDescription.trim() || undefined
      });

      if (response.success && response.data) {
        setTripPlans([response.data, ...tripPlans]);
        toast.success(t('planCreatedSuccess'));
        setNewPlanName("");
        setNewPlanDescription("");
        setIsDialogOpen(false);
        navigate(`/plan/${response.data.id}`);
      } else {
        toast.error(response.error || t('errorCreatingPlan'));
      }
    } catch (err) {
      console.error('Error creating trip plan:', err);
      toast.error(t('errorCreatingPlan'));
    } finally {
      setIsCreating(false);
    }
  };

  // Редактирование плана поездки
  const handleUpdatePlan = async () => {
    if (!editingPlan || !editingPlan.name.trim()) {
      toast.error(t('planNameRequired'));
      return;
    }

    setIsEditing(true);
    try {
      const response = await api.tripPlans.update(editingPlan.id, {
        name: editingPlan.name.trim(),
        description: editingPlan.description?.trim() || undefined
      });

      if (response.success && response.data) {
        setTripPlans(tripPlans.map(plan => 
          plan.id === response.data.id ? response.data : plan
        ));
        toast.success(t('planUpdatedSuccess'));
        setEditingPlan(null);
      } else {
        toast.error(response.error || t('errorUpdatingPlan'));
      }
    } catch (err) {
      console.error('Error updating trip plan:', err);
      toast.error(t('errorUpdatingPlan'));
    } finally {
      setIsEditing(false);
    }
  };

  // Удаление плана поездки
  const handleDeletePlan = async (planId: string) => {
    if (isDeleting) return; // Предотвращаем повторное нажатие

    setIsDeleting(planId);
    try {
      const response = await api.tripPlans.delete(planId);

      if (response.success) {
        setTripPlans(tripPlans.filter(plan => plan.id !== planId));
        toast.success(t('planDeletedSuccess'));
      } else {
        toast.error(response.error || t('errorDeletingPlan'));
      }
    } catch (err) {
      console.error('Error deleting trip plan:', err);
      toast.error(t('errorDeletingPlan'));
    } finally {
      setIsDeleting(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#D3E4FD1A]">
      <Header 
        showBackButton={false} 
        showTabs={false}
      />

      <main className="container mx-auto px-4 py-6 space-y-8">
        {/* Banner with reduced opacity */}
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="w-full rounded-2xl overflow-hidden relative h-48 md:h-64"
        >
          <div className="absolute inset-0 bg-gradient-to-r from-[#FF7F51]/45 to-[#FEC6A1]/35 z-10" />
          <img 
            src="https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=2021&auto=format&fit=crop" 
            alt="Travel Banner" 
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 flex flex-col justify-center items-center z-20 p-6 text-center">
            <h1 className="text-white text-3xl md:text-4xl font-bold drop-shadow-lg mb-2">
              {t('exploreWorld')}
            </h1>
            <p className="text-white text-lg md:text-xl drop-shadow-md">
              {t('planTravel')}
            </p>
          </div>
        </motion.div>

        {/* Action Buttons */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="flex justify-center gap-4 flex-wrap"
        >
          {/* Create Trip Plan Button */}
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button 
                size="lg" 
                className="bg-[#FF7F51] hover:bg-[#FF7F51]/90 text-white font-medium text-lg py-6 px-8"
              >
                <Plus className="mr-2 h-5 w-5" />
                {t('createTripPlan')}
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px]">
              <DialogHeader>
                <DialogTitle>{t('createNewPlan')}</DialogTitle>
                <DialogDescription>
                  {t('enterPlanDetails')}
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label htmlFor="name">{t('planName')}</Label>
                  <Input
                    id="name"
                    value={newPlanName}
                    onChange={(e) => setNewPlanName(e.target.value)}
                    placeholder={t('enterPlanName')}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="description">{t('planDescription')}</Label>
                  <Textarea
                    id="description"
                    value={newPlanDescription}
                    onChange={(e) => setNewPlanDescription(e.target.value)}
                    placeholder={t('enterPlanDescription')}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button 
                  type="submit" 
                  onClick={handleCreatePlan}
                  disabled={isCreating || !newPlanName.trim()}
                >
                  {isCreating ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      {t('creating')}
                    </>
                  ) : (
                    t('create')
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          
          <Link to="/ai-planner">
            <Button 
              size="lg" 
              className="bg-[#4A8CFF] hover:bg-[#4A8CFF]/90 text-white font-medium text-lg py-6 px-8"
            >
              <Map className="mr-2 h-5 w-5" />
              {t('createPlanWithAI')}
            </Button>
          </Link>
        </motion.div>

        {/* My Trip Plans Section */}
        <div className="pt-4">
          <h2 className="text-2xl font-medium text-black mb-6">{t('myTripPlans')}</h2>
          
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[...Array(3)].map((_, i) => (
                <Card key={i} className="p-4 space-y-3">
                  <Skeleton className="h-6 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                  <div className="flex justify-end space-x-2 pt-2">
                    <Skeleton className="h-9 w-9 rounded-md" />
                    <Skeleton className="h-9 w-9 rounded-md" />
                  </div>
                </Card>
              ))}
            </div>
          ) : error ? (
            <div className="text-center py-8 text-red-500">
              <p>{error}</p>
              <Button 
                onClick={() => window.location.reload()} 
                variant="outline" 
                className="mt-4"
              >
                {t('tryAgain')}
              </Button>
            </div>
          ) : tripPlans.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <p className="mb-4">{t('noTripPlansYet')}</p>
              <p>{t('createYourFirstPlan')}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {tripPlans.map(plan => (
                <motion.div
                  key={plan.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={{ scale: 1.02 }}
                  transition={{ duration: 0.2 }}
                >
                  <Card className="overflow-hidden">
                    <Link to={`/plan/${plan.id}`} className="block p-4">
                      <h3 className="text-lg font-semibold">{plan.name}</h3>
                      {plan.description && (
                        <p className="text-sm text-gray-500 mt-1 line-clamp-2">
                          {plan.description}
                        </p>
                      )}
                    </Link>
                    <div className="flex justify-end p-2 bg-gray-50 border-t">
                      {/* Edit Plan Dialog */}
                      <Dialog>
                        <DialogTrigger asChild>
                          <Button 
                            variant="ghost" 
                            size="sm"
                            onClick={() => setEditingPlan({...plan})}
                          >
                            <Edit className="h-4 w-4 text-blue-600" />
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>{t('editPlan')}</DialogTitle>
                          </DialogHeader>
                          {editingPlan && (
                            <div className="grid gap-4 py-4">
                              <div className="grid gap-2">
                                <Label htmlFor="edit-name">{t('planName')}</Label>
                                <Input
                                  id="edit-name"
                                  value={editingPlan.name}
                                  onChange={(e) => setEditingPlan({
                                    ...editingPlan,
                                    name: e.target.value
                                  })}
                                />
                              </div>
                              <div className="grid gap-2">
                                <Label htmlFor="edit-description">{t('planDescription')}</Label>
                                <Textarea
                                  id="edit-description"
                                  value={editingPlan.description || ''}
                                  onChange={(e) => setEditingPlan({
                                    ...editingPlan,
                                    description: e.target.value
                                  })}
                                />
                              </div>
                            </div>
                          )}
                          <DialogFooter>
                            <Button 
                              onClick={handleUpdatePlan}
                              disabled={isEditing || !editingPlan?.name?.trim()}
                            >
                              {isEditing ? (
                                <>
                                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                  {t('saving')}
                                </>
                              ) : (
                                t('save')
                              )}
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>

                      {/* Delete Button */}
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => handleDeletePlan(plan.id)}
                        disabled={isDeleting === plan.id}
                      >
                        {isDeleting === plan.id ? (
                          <Loader2 className="h-4 w-4 animate-spin text-red-600" />
                        ) : (
                          <Trash2 className="h-4 w-4 text-red-600" />
                        )}
                      </Button>
                    </div>
                  </Card>
                </motion.div>
              ))}
            </div>
          )}
        </div>

        {/* Destinations Grid */}
        <div className="pt-4">
          <h2 className="text-2xl font-medium text-black mb-6">{t('popularDestinations')}</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {shuffledDestinations.map((destination, index) => (
              <DestinationCard
                key={destination.id}
                id={destination.id}
                name={destination.nameKey[language]}
                image={destination.image}
                delay={index}
              />
            ))}
          </div>
        </div>
      </main>
    </div>
  );
};

export default Home;
