import { useState } from "react";
import { toast } from "sonner";

import badge from "@/assets/software-vala-badge.png.asset.json";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { clearEverything } from "@/lib/boss/clear";
import { play } from "@/lib/boss/sound";
import { useBoss } from "@/lib/boss/store";

import { Choice, Glass, SureButton, SwitchRow } from "../kit";

export function PreferencesView() {
  const { prefs, bossName, currency, examples, quiet, change, setExamples } = useBoss();
  const [name, setName] = useState(bossName);
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-5 pt-1">
        <img
          src={badge.url}
          alt="Software Vala, The Name of Trust"
          className="size-24 drop-shadow-[0_14px_14px_oklch(0.08_0.03_264/70%)]"
        />
        <div>
          <h1 className="text-3xl font-medium tracking-tighter">Your preferences</h1>
          <p className="mt-1 text-muted-foreground">Super Admin of Software Vala</p>
        </div>
      </div>
      <div className="grid gap-4 @3xl:grid-cols-2">
        <Glass title="You">
          <form
            className="grid gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              const next = name.trim() || "Boss";
              if (next !== bossName)
                change(
                  "system",
                  `Changed the Boss's name to ${next}`,
                  (s) => void (s.bossName = next),
                );
            }}
          >
            <Label htmlFor="boss-name">What AYRA calls you</Label>
            <div className="flex gap-2">
              <Input
                id="boss-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={40}
              />
              <Button type="submit" variant="secondary" className="h-10">
                Save
              </Button>
            </div>
          </form>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <span className="font-medium">Currency</span>
            <Choice
              small
              label="Currency"
              value={currency}
              onChange={(c) =>
                change(
                  "finance",
                  `Changed the currency to ${c}. Amounts were not converted`,
                  (s) => void (s.currency = c),
                )
              }
              options={["INR", "USD", "EUR", "GBP"].map((c) => ({ id: c, name: c }))}
            />
          </div>
        </Glass>
        <Glass title="Workspace">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <span className="font-medium">Sidebar position</span>
            <Choice
              small
              label="Sidebar position"
              value={prefs.side}
              onChange={(side) => quiet((s) => void (s.prefs.side = side))}
              options={[
                { id: "left", name: "Left" },
                { id: "right", name: "Right" },
              ]}
            />
          </div>
          <ul className="border-t pt-3">
            <SwitchRow
              title="Show AYRA"
              detail="On a computer"
              on={prefs.ayraOpen}
              onChange={(on) => quiet((s) => void (s.prefs.ayraOpen = on))}
            />
            <SwitchRow
              title="Movement"
              detail="Animations and changing light"
              on={prefs.motion}
              onChange={(on) => quiet((s) => void (s.prefs.motion = on))}
            />
          </ul>
        </Glass>
        <Glass title="Sound">
          <ul>
            <SwitchRow
              title="AYRA's voice"
              detail="Uses the voice built into your browser"
              on={prefs.voice}
              onChange={(on) => quiet((s) => void (s.prefs.voice = on))}
            />
            <SwitchRow
              title="Button sounds"
              on={prefs.sound}
              onChange={(on) => {
                quiet((s) => void (s.prefs.sound = on));
                if (on) play("good");
              }}
            />
          </ul>
          <div className="mt-4 flex items-center gap-4">
            <span className="text-sm text-muted-foreground">Volume</span>
            <Slider
              value={[prefs.volume]}
              max={100}
              step={5}
              disabled={!prefs.sound}
              aria-label="Button sound volume"
              onValueChange={([v]) => quiet((s) => void (s.prefs.volume = v ?? 0))}
              onValueCommit={() => play("good")}
            />
          </div>
        </Glass>
        <Glass title="Records">
          <ul>
            <SwitchRow
              title="Example records"
              detail="Fills the panel with labelled samples. Switch off to remove them all."
              on={examples}
              onChange={setExamples}
            />
          </ul>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <p className="max-w-[34ch] text-sm text-muted-foreground">
              Records and project files are kept in this browser, passwords in your encrypted vault.
              Clearing them cannot be undone.
            </p>
            <SureButton
              variant="secondary"
              onSure={() =>
                void clearEverything().then(
                  () => {
                    setName("Boss");
                    toast.success("Everything is cleared");
                  },
                  (e: unknown) =>
                    toast.error(e instanceof Error ? e.message : "That didn't work. Try again."),
                )
              }
            >
              Clear everything
            </SureButton>
          </div>
        </Glass>
      </div>
    </div>
  );
}
