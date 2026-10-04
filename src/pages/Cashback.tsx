import { motion } from "framer-motion";
import { Gift, ArrowRight, Percent, CreditCard, Trophy, Zap } from "lucide-react";
import MainNav from "@/components/MainNav";
import { Button } from "@/components/ui/button";
import { useLanguage } from '@/i18n';

const CASHBACK_TIERS = [
  { level: "Silver", min: 0, max: 499, cashback: 3, color: "bg-gray-100 text-gray-700", border: "border-gray-200" },
  { level: "Gold", min: 500, max: 1999, cashback: 5, color: "bg-yellow-50 text-yellow-700", border: "border-yellow-200" },
  { level: "Platinum", min: 2000, max: null, cashback: 8, color: "bg-purple-50 text-purple-700", border: "border-purple-200" },
];

const HOW_IT_WORKS = [
  { icon: CreditCard, title: "Book any trip", desc: "Book flights, trains or hotels through PlanVia" },
  { icon: Percent, title: "Earn cashback", desc: "Get up to 8% cashback on every booking you make" },
  { icon: Trophy, title: "Unlock rewards", desc: "Reach higher tiers to unlock bigger cashback rates" },
  { icon: Zap, title: "Withdraw anytime", desc: "Transfer your rewards to your bank or use for future trips" },
];

const Cashback = () => {
  const { language } = useLanguage();
  const de = language === 'de';
  return (
    <div className="min-h-screen bg-background">
      <MainNav />

      {/* Hero */}
      <section className="relative bg-gradient-to-br from-primary to-orange-600 py-20 overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-10 left-10 w-64 h-64 bg-white rounded-full blur-3xl" />
          <div className="absolute bottom-0 right-20 w-96 h-96 bg-white rounded-full blur-3xl" />
        </div>
        <div className="container mx-auto px-4 relative z-10 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className="inline-flex items-center gap-2 bg-white/20 text-white text-sm font-medium px-4 py-1.5 rounded-full mb-5 border border-white/30">
              <Gift className="h-4 w-4" />
              {de ? 'Cashback & Prämien' : 'Cashback & Rewards'}
            </div>
            <h1 className="text-4xl md:text-5xl font-bold text-white mb-4">
              {de ? 'Reisen und dabei sparen' : 'Earn While You Travel'}
            </h1>
            <p className="text-white/80 text-lg mb-8 max-w-xl mx-auto">
              {de ? 'Erhalte Cashback für jede Buchung und schalte exklusive Reiseprämien frei' : 'Get cashback on every booking and unlock exclusive travel rewards'}
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button size="lg" className="rounded-full bg-white text-primary hover:bg-white/90 px-8 gap-2">
                {de ? 'Jetzt sammeln' : 'Start Earning'} <ArrowRight className="h-4 w-4" />
              </Button>
              <Button size="lg" variant="outline" className="rounded-full border-white text-white hover:bg-white/10 px-8">
                {de ? 'Guthaben ansehen' : 'View My Balance'}
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Stats */}
      <div className="bg-card border-b border-border">
        <div className="container mx-auto px-4 py-8 grid grid-cols-3 gap-6 text-center">
          {[
            { value: "Up to 8%", label: "Cashback rate" },
            { value: "50K+", label: "Happy travelers" },
            { value: "$2M+", label: "Rewards paid out" },
          ].map(({ value, label }) => (
            <div key={label}>
              <p className="text-2xl md:text-3xl font-bold text-primary">{value}</p>
              <p className="text-sm text-muted-foreground mt-1">{label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Cashback Tiers */}
      <section className="container mx-auto px-4 py-14">
        <div className="text-center mb-10">
          <h2 className="text-2xl font-bold text-foreground">{de ? 'Cashback-Stufen' : 'Cashback Tiers'}</h2>
          <p className="text-muted-foreground mt-2">{de ? 'Je mehr du buchst, desto mehr erhältst du zurück' : 'The more you book, the more you earn'}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-3xl mx-auto">
          {CASHBACK_TIERS.map((tier, i) => (
            <motion.div
              key={tier.level}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.1 }}
                className={`rounded-2xl border-2 p-6 text-center bg-card ${tier.border}`}
            >
              <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-semibold mb-4 ${tier.color}`}>
                <Trophy className="h-4 w-4" />
                {tier.level}
              </div>
              <p className="text-5xl font-bold text-foreground mb-2">{tier.cashback}%</p>
              <p className="text-sm text-muted-foreground">
                {tier.max
                  ? `$${tier.min} – $${tier.max} ${de ? 'ausgegeben' : 'spent'}`
                  : `$${tier.min}+ ${de ? 'ausgegeben' : 'spent'}`}
              </p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section className="bg-secondary/40 py-14">
        <div className="container mx-auto px-4">
          <div className="text-center mb-10">
            <h2 className="text-2xl font-bold text-foreground">How It Works</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {HOW_IT_WORKS.map(({ icon: Icon, title, desc }, i) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="bg-card rounded-2xl p-6 text-center shadow-sm"
              >
                <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mx-auto mb-4">
                  <Icon className="h-6 w-6 text-primary" />
                </div>
                <h3 className="font-semibold text-foreground mb-2">{title}</h3>
                <p className="text-sm text-muted-foreground">{desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="container mx-auto px-4 py-14 text-center">
        <h2 className="text-2xl font-bold text-foreground mb-4">{de ? 'Bereit für deine erste Prämie?' : 'Ready to start earning?'}</h2>
        <p className="text-muted-foreground mb-6">{de ? 'Buche deine erste Reise und erhalte sofort Cashback' : 'Book your first trip and get cashback instantly'}</p>
        <Button size="lg" className="rounded-full px-8">
          {de ? 'Jetzt Reise buchen' : 'Book a Trip Now'} <ArrowRight className="h-4 w-4 ml-2" />
        </Button>
      </section>
    </div>
  );
};

export default Cashback;
