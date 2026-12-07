import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Platform, View } from "react-native";
import { useRouter } from "expo-router";
import {
  emptyUndo,
  pushUndo,
  takeRedo,
  takeUndo,
  type UndoEntry,
  type UndoState,
} from "@jc/domain";
import { elevation } from "@jc/design";
import { SearchDialog } from "@/features/search/SearchDialog";
import { isTyping } from "@/shared/lib/is-typing";
import { Button } from "@/shared/ui/button";
import { Text } from "@/shared/ui/text";

/** De quoi défaire un geste, et de quoi le refaire. */
export type UndoAction = {
  undo: () => Promise<unknown>;
  redo: () => Promise<unknown>;
};

type ShortcutsContextValue = {
  /** Ouvre la recherche de l'app (Cmd/Ctrl + K). */
  openSearch: (initialQuery?: string) => void;
  /** Dépose un geste annulable : « Annuler » et Cmd/Ctrl + Z le défont. */
  recordUndo: (label: string, action: UndoAction) => void;
  /** Un écran déclare sa barre de recherche : Cmd/Ctrl + F l'atteint. Rend de quoi la retirer. */
  registerSearchField: (focus: () => void) => () => void;
};

const ShortcutsContext = createContext<ShortcutsContextValue | null>(null);

/** Le bandeau « Annuler » reste le temps de le lire, puis laisse la place. */
const NOTICE_MS = 8_000;

type Notice = { text: string; button: "undo" | "redo" | null };

/**
 * Raccourcis clavier communs et pile d'annulation (Cmd/Ctrl + Z, Rétablir).
 *
 * Un seul écouteur pour toute l'app, comme la liste des mails : un écran qui
 * ajoute le sien finit par se battre avec les autres. Sur téléphone, où il n'y a
 * pas de clavier, le même geste passe par le bandeau « Annuler » : les quatre
 * plateformes se comportent pareil.
 */
export function ShortcutsProvider({
  onSearchNavigate,
  children,
}: {
  /** Après le choix d'un résultat : le tiroir de navigation se referme sur téléphone. */
  onSearchNavigate?: () => void;
  children: ReactNode;
}) {
  const router = useRouter();
  const [searching, setSearching] = useState(false);
  const [searchStart, setSearchStart] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);

  const stack = useRef<UndoState<UndoAction>>(emptyUndo());
  const busy = useRef(false);
  const fields = useRef<(() => void)[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((next: Notice | null) => {
    if (timer.current) clearTimeout(timer.current);
    setNotice(next);
    if (next) timer.current = setTimeout(() => setNotice(null), NOTICE_MS);
  }, []);

  const recordUndo = useCallback(
    (label: string, action: UndoAction) => {
      stack.current = pushUndo(stack.current, { label, action });
      show({ text: label, button: "undo" });
    },
    [show],
  );

  const step = useCallback(
    async (direction: "undo" | "redo") => {
      if (busy.current) return;
      const taken = direction === "undo" ? takeUndo(stack.current) : takeRedo(stack.current);
      if (!taken) return;
      busy.current = true;
      stack.current = taken.state;
      const entry: UndoEntry<UndoAction> = taken.entry;
      try {
        await (direction === "undo" ? entry.action.undo() : entry.action.redo());
        show(
          direction === "undo"
            ? { text: `Annulé : ${entry.label}`, button: "redo" }
            : { text: `Rétabli : ${entry.label}`, button: "undo" },
        );
      } catch {
        // Le détail d'une erreur serveur ne se montre pas (il peut citer des données) ;
        // et les gestes d'avant dépendent peut-être de celui-ci : on repart d'une pile vide.
        stack.current = emptyUndo();
        show({
          text: "Impossible de l'annuler.",
          button: null,
        });
      } finally {
        busy.current = false;
      }
    },
    [show],
  );

  const registerSearchField = useCallback((focus: () => void) => {
    fields.current.push(focus);
    return () => {
      fields.current = fields.current.filter((item) => item !== focus);
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || !(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();

      // Cmd/Ctrl + K : la recherche de l'app, même depuis un champ (Notion, Linear, Slack).
      if (key === "k" && !event.shiftKey) {
        event.preventDefault();
        setSearching(true);
        return;
      }

      // Cmd/Ctrl + F : la barre du bandeau quand l'écran en a une ; sinon le
      // navigateur garde sa recherche dans la page.
      if (key === "f" && !event.shiftKey) {
        const focus = fields.current[fields.current.length - 1];
        if (!focus) return;
        event.preventDefault();
        focus();
        return;
      }

      // Dans un champ, Cmd/Ctrl + Z annule la frappe : c'est celle du navigateur qui compte.
      if (isTyping(event.target)) return;
      if (key === "z") {
        event.preventDefault();
        void step(event.shiftKey ? "redo" : "undo");
      } else if (key === "y" && event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        void step("redo");
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [step]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const value = useMemo<ShortcutsContextValue>(
    () => ({
      openSearch: (initialQuery) => {
        // Un bouton passe son événement d'appui à qui le reçoit : seul un texte est une recherche.
        setSearchStart(typeof initialQuery === "string" ? initialQuery : "");
        setSearching(true);
      },
      recordUndo,
      registerSearchField,
    }),
    [recordUndo, registerSearchField],
  );

  return (
    <ShortcutsContext.Provider value={value}>
      {children}
      <SearchDialog
        open={searching}
        initialQuery={searchStart}
        onClose={() => setSearching(false)}
        onSelect={(conversation) => {
          setSearching(false);
          router.push(`/chat/${conversation.id}` as never);
          onSearchNavigate?.();
        }}
      />
      {notice ? <UndoNotice notice={notice} onPress={(direction) => void step(direction)} /> : null}
    </ShortcutsContext.Provider>
  );
}

function UndoNotice({
  notice,
  onPress,
}: {
  notice: Notice;
  onPress: (direction: "undo" | "redo") => void;
}) {
  const { button } = notice;
  return (
    // Posé au-dessus du contenu, en bas : visible partout, sans prendre la place d'un écran.
    <View
      pointerEvents="box-none"
      className="absolute inset-x-0 bottom-4 z-50 items-center px-4"
      accessibilityLiveRegion="polite"
    >
      <View
        className="border-border bg-card max-w-full flex-row items-center gap-2 rounded-lg border py-1 pl-4 pr-2"
        style={{ boxShadow: elevation.floating.web }}
      >
        <Text className="shrink text-sm" numberOfLines={2}>
          {notice.text}
        </Text>
        {button ? (
          <Button
            variant="ghost"
            size="sm"
            onPress={() => onPress(button)}
            accessibilityRole="button"
            accessibilityLabel={button === "undo" ? "Annuler" : "Rétablir"}
          >
            <Text className="text-primary font-semibold">
              {button === "undo" ? "Annuler" : "Rétablir"}
            </Text>
          </Button>
        ) : null}
      </View>
    </View>
  );
}

export function useShortcuts(): ShortcutsContextValue {
  const value = useContext(ShortcutsContext);
  if (!value) throw new Error("useShortcuts doit être appelé sous <ShortcutsProvider>.");
  return value;
}
