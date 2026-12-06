import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { VoiceButton } from "@/components/ui/VoiceButton";
import { Loader2, Mic } from "lucide-react";

interface VoiceInventoryTabProps {
  transcript: string;
  setTranscript: (val: string) => void;
  isProcessingVoice: boolean;
  onApplyVoice: () => void;
}

export function VoiceInventoryTab({
  transcript,
  setTranscript,
  isProcessingVoice,
  onApplyVoice,
}: VoiceInventoryTabProps) {
  return (
    <Card className="backdrop-blur-2xl bg-white/10 border border-violet-400/20 rounded-3xl">
      <CardHeader>
        <CardTitle className="text-2xl font-bold text-violet-100 flex items-center gap-2">
          <Mic className="h-6 w-6 text-violet-400" />
          Voice Inventory Assistant
        </CardTitle>
        <CardDescription className="text-violet-300/70">
          Speak commands like &quot;Sell 5 units of Office Chair&quot; to update stock automatically
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-3">
          <VoiceButton
            onTranscript={(text) => setTranscript(text)}
            onClear={() => setTranscript("")}
          />
          <span className="text-sm text-violet-200/80">
            {transcript ? `Transcript: "${transcript}"` : "Click the mic and speak your inventory command"}
          </span>
        </div>
        <Button
          onClick={onApplyVoice}
          disabled={isProcessingVoice || !transcript.trim()}
          className="bg-violet-600 hover:bg-violet-500 text-white font-bold rounded-xl"
        >
          {isProcessingVoice ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin mr-2" /> Processing...
            </>
          ) : (
            "Apply Voice Command"
          )}
        </Button>
      </CardContent>
    </Card>
  );
}
