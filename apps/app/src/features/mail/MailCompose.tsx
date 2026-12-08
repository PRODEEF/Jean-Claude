import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { Bold, ChevronLeft, Italic, Link2, List, Paperclip, X } from "lucide-react-native";
import {
  MAIL_MAX_ATTACHMENTS,
  MAIL_MAX_ATTACHMENTS_BYTES,
  type MailAccount,
  type MailContact,
  type MailDraft,
} from "@jc/domain";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { Input } from "@/shared/ui/input";
import { Text } from "@/shared/ui/text";
import { useMailContacts, useSendMail } from "./use-mail";
import { clearMailDraft, saveMailDraft, type SavedDraft } from "./use-mail-draft";

/** Le temps pour se raviser : le mail ne part qu'une fois ce délai écoulé. */
const UNDO_DELAY_MS = 5000;

/** « a@b.fr, c@d.fr » → liste d'adresses ; la validation fine reste au serveur. */
function parseRecipients(value: string): string[] {
  return value
    .split(/[\s,;]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/** Un fichier choisi, déjà lu : le contenu part en base64 avec le message. */
type Attached = { name: string; type: string; size: number; content: string };

/** « 1,2 Mo », « 340 Ko » : la taille d'un fichier, pour l'œil. */
function sizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
}

/**
 * Le contenu d'un fichier choisi, en base64. Lecture d'un fichier local (adresse `blob:` ou
 * `file:`), pas un appel à l'API : le passage par `@jc/api-client` ne s'applique pas ici.
 */
async function readAsBase64(uri: string): Promise<string> {
  const blob = await (await fetch(uri)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Le fichier n'a pas pu être lu."));
    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.readAsDataURL(blob);
  });
}

/** Le dernier mot tapé dans un champ d'adresses : celui qu'on est en train d'écrire. */
const LAST_TOKEN = /[^\s,;]*$/;

/**
 * Adresses déjà rencontrées qui ressemblent à ce qu'on tape (adresse ou nom). Un appui complète le
 * dernier mot ; les adresses déjà dans le champ ne sont pas reproposées.
 */
function Suggestions({
  value,
  onChange,
  contacts,
}: {
  value: string;
  onChange: (next: string) => void;
  contacts: MailContact[];
}) {
  const token = (LAST_TOKEN.exec(value)?.[0] ?? "").toLowerCase();
  if (token.length < 2) return null;
  const present = new Set(parseRecipients(value).map((entry) => entry.toLowerCase()));
  const matches = contacts
    .filter(
      (contact) =>
        !present.has(contact.address) &&
        (contact.address.includes(token) || contact.name.toLowerCase().includes(token)),
    )
    .slice(0, 5);
  if (matches.length === 0) return null;

  return (
    <View className="border-border overflow-hidden rounded-md border">
      {matches.map((contact) => (
        <Pressable
          key={contact.address}
          onPress={() => onChange(`${value.replace(LAST_TOKEN, "")}${contact.address}, `)}
          accessibilityRole="button"
          accessibilityLabel={`Écrire à ${contact.name || contact.address}`}
          className="border-border active:bg-muted min-h-9 justify-center border-b px-3 py-1 last:border-b-0"
        >
          <Text className="text-sm" numberOfLines={1}>
            {contact.name || contact.address}
          </Text>
          {contact.name ? (
            <Text className="text-muted-foreground text-xs" numberOfLines={1}>
              {contact.address}
            </Text>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}

/**
 * Rédaction d'un mail (nouveau, réponse, transfert).
 *
 * Écrit par l'utilisateur lui-même : l'assistant ne rédige ni n'envoie jamais
 * à sa place (§12.1). Texte avec mise en forme simple (gras, italique, lien, liste), pièces jointes
 * jusqu'à 3 Mo en tout.
 */
export function MailCompose({
  accounts,
  accountId,
  draft,
  draftKey,
  saved,
  onClose,
}: {
  accounts: MailAccount[];
  accountId: string;
  draft: MailDraft;
  /** Où le brouillon se retient : un par nouveau message, un par réponse. */
  draftKey: string;
  /** Brouillon retrouvé sur l'appareil ; remplace le modèle de départ. */
  saved: SavedDraft | null;
  onClose: () => void;
}) {
  const send = useSendMail();
  const [files, setFiles] = useState<Attached[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [from, setFrom] = useState(saved?.from ?? accountId);
  const [to, setTo] = useState(saved?.to ?? draft.to.join(", "));
  const [cc, setCc] = useState(saved?.cc ?? draft.cc.join(", "));
  const [bcc, setBcc] = useState(saved?.bcc ?? "");
  const [showCopies, setShowCopies] = useState(
    saved ? saved.cc !== "" || saved.bcc !== "" : draft.cc.length > 0,
  );
  const [subject, setSubject] = useState(saved?.subject ?? draft.subject);
  const [text, setText] = useState(saved?.text ?? draft.text);
  // Compte à rebours de « Annuler l'envoi » : non nul tant que le mail n'est pas parti.
  const [leaving, setLeaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  // Le brouillon se retient dès qu'on touche à un champ, pas avant : un modèle de
  // réponse jamais modifié n'a pas à être gardé. Un envoi en cours le fige.
  const touched = useRef(saved !== null);
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    touched.current = true;
  }, [from, to, cc, bcc, subject, text]);
  useEffect(() => {
    if (!touched.current || leaving) return;
    const timer = setTimeout(
      () => saveMailDraft(draftKey, { from, to, cc, bcc, subject, text }),
      500,
    );
    return () => clearTimeout(timer);
  }, [draftKey, from, to, cc, bcc, subject, text, leaving]);

  const contacts = useMailContacts(from).data ?? [];

  const attach = async () => {
    setFileError(null);
    const picked = await DocumentPicker.getDocumentAsync({
      multiple: true,
      copyToCacheDirectory: true,
    });
    if (picked.canceled) return;
    try {
      const next = [...files];
      let total = next.reduce((sum, file) => sum + file.size, 0);
      for (const asset of picked.assets) {
        const size = asset.size ?? 0;
        if (next.length >= MAIL_MAX_ATTACHMENTS) {
          setFileError(`Dix fichiers au plus par message.`);
          break;
        }
        if (total + size > MAIL_MAX_ATTACHMENTS_BYTES) {
          setFileError(
            "Les pièces jointes dépassent 3 Mo en tout : « " + asset.name + " » n'est pas ajouté.",
          );
          continue;
        }
        total += size;
        next.push({
          name: asset.name,
          type: asset.mimeType ?? "application/octet-stream",
          size,
          content: await readAsBase64(asset.uri),
        });
      }
      setFiles(next);
    } catch {
      setFileError("Un fichier n'a pas pu être lu. Réessayez.");
    }
  };

  // Mise en forme : entoure la sélection de ses marques (le serveur en tire l'HTML à l'envoi).
  const format = (transform: (selected: string) => string, wholeLines = false) => {
    const end = selection.end;
    const start = wholeLines ? text.lastIndexOf("\n", selection.start - 1) + 1 : selection.start;
    setText(text.slice(0, start) + transform(text.slice(start, end)) + text.slice(end));
  };

  const recipients = parseRecipients(to);
  const canSend = recipients.length + parseRecipients(cc).length + parseRecipients(bcc).length > 0;

  const startSending = () => {
    setLeaving(true);
    timer.current = setTimeout(() => {
      send.mutate(
        {
          accountId: from,
          mail: {
            to: recipients,
            cc: parseRecipients(cc),
            bcc: parseRecipients(bcc),
            subject,
            text,
            ...(draft.inReplyTo ? { inReplyTo: draft.inReplyTo } : {}),
            attachments: files.map((file) => ({
              filename: file.name,
              contentType: file.type,
              content: file.content,
            })),
          },
        },
        {
          onSuccess: () => {
            clearMailDraft(draftKey);
            onClose();
          },
          // Parti de travers : on rend la main, le brouillon est intact.
          onError: () => setLeaving(false),
        },
      );
    }, UNDO_DELAY_MS);
  };

  const cancelSending = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setLeaving(false);
  };

  const locked = leaving;

  return (
    <View className="flex-1">
      <View className="border-border flex-row items-center justify-between border-b px-2 py-1">
        <Button
          variant="ghost"
          size="sm"
          onPress={onClose}
          disabled={locked}
          accessibilityRole="button"
          accessibilityLabel="Fermer sans envoyer"
        >
          <Icon as={ChevronLeft} className="size-4" />
          <Text>Fermer</Text>
        </Button>
        {leaving ? (
          <Button
            variant="outline"
            size="sm"
            onPress={cancelSending}
            disabled={send.isPending}
            accessibilityRole="button"
            accessibilityLabel="Annuler l'envoi"
          >
            <Text>{send.isPending ? "Envoi…" : "Annuler l'envoi"}</Text>
          </Button>
        ) : (
          <Button
            size="sm"
            disabled={!canSend}
            onPress={startSending}
            accessibilityRole="button"
            accessibilityLabel="Envoyer"
          >
            <Text>Envoyer</Text>
          </Button>
        )}
      </View>

      <ScrollView className="flex-1" contentContainerClassName="gap-3 p-4">
        {saved && !leaving ? (
          <View className="flex-row items-center justify-between gap-2">
            <Text className="text-muted-foreground text-xs">Brouillon retrouvé.</Text>
            <Button
              variant="ghost"
              size="sm"
              onPress={() => {
                clearMailDraft(draftKey);
                onClose();
              }}
              accessibilityRole="button"
              accessibilityLabel="Jeter le brouillon"
            >
              <Text>Jeter le brouillon</Text>
            </Button>
          </View>
        ) : null}

        {leaving && !send.isPending ? (
          <Text className="text-muted-foreground text-xs">
            Le mail part dans quelques secondes. Appuyez sur « Annuler l'envoi » pour le retenir.
          </Text>
        ) : null}

        {accounts.length > 1 ? (
          <View className="gap-1">
            <Text className="text-muted-foreground text-xs">De</Text>
            <View className="flex-row flex-wrap gap-1">
              {accounts.map((account) => (
                <Pressable
                  key={account.id}
                  disabled={locked}
                  onPress={() => setFrom(account.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: from === account.id }}
                  accessibilityLabel={`Écrire depuis ${account.address}`}
                  className={
                    from === account.id
                      ? "bg-primary rounded-md px-3 py-2"
                      : "border-border rounded-md border px-3 py-2"
                  }
                >
                  <Text
                    className={from === account.id ? "text-primary-foreground text-sm" : "text-sm"}
                  >
                    {account.address}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          <Text className="text-muted-foreground text-xs">
            {`De : ${accounts.find((account) => account.id === from)?.address ?? ""}`}
          </Text>
        )}

        <View className="gap-1">
          <Text className="text-muted-foreground text-xs">À</Text>
          <Input
            value={to}
            onChangeText={setTo}
            editable={!locked}
            placeholder="destinataire@exemple.fr"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            accessibilityLabel="Destinataires"
          />
          <Suggestions value={to} onChange={setTo} contacts={contacts} />
        </View>

        {showCopies ? (
          <>
            <View className="gap-1">
              <Text className="text-muted-foreground text-xs">Cc</Text>
              <Input
                value={cc}
                onChangeText={setCc}
                editable={!locked}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                accessibilityLabel="Destinataires en copie"
              />
              <Suggestions value={cc} onChange={setCc} contacts={contacts} />
            </View>
            <View className="gap-1">
              <Text className="text-muted-foreground text-xs">Cci (copie cachée)</Text>
              <Input
                value={bcc}
                onChangeText={setBcc}
                editable={!locked}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                accessibilityLabel="Destinataires en copie cachée"
              />
              <Suggestions value={bcc} onChange={setBcc} contacts={contacts} />
            </View>
          </>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            className="self-start"
            onPress={() => setShowCopies(true)}
            accessibilityRole="button"
            accessibilityLabel="Ajouter Cc et Cci"
          >
            <Text>Cc / Cci</Text>
          </Button>
        )}

        <View className="gap-1">
          <Text className="text-muted-foreground text-xs">Objet</Text>
          <Input
            value={subject}
            onChangeText={setSubject}
            editable={!locked}
            accessibilityLabel="Objet"
          />
        </View>

        <View className="gap-1">
          <Text className="text-muted-foreground text-xs">Message</Text>
          <View className="flex-row items-center gap-1">
            {[
              { icon: Bold, label: "Gras", run: () => format((s) => `**${s || "gras"}**`) },
              { icon: Italic, label: "Italique", run: () => format((s) => `*${s || "italique"}*`) },
              {
                icon: Link2,
                label: "Lien",
                run: () => format((s) => `[${s || "texte"}](https://)`),
              },
              {
                icon: List,
                label: "Liste",
                run: () =>
                  format(
                    (s) =>
                      (s || "")
                        .split("\n")
                        .map((line) => (line.startsWith("- ") ? line : `- ${line}`))
                        .join("\n"),
                    true,
                  ),
              },
            ].map((tool) => (
              <Button
                key={tool.label}
                variant="ghost"
                size="icon"
                disabled={locked}
                onPress={tool.run}
                accessibilityRole="button"
                accessibilityLabel={tool.label}
              >
                <Icon as={tool.icon} className="size-4" />
              </Button>
            ))}
          </View>
          <Input
            value={text}
            onChangeText={setText}
            onSelectionChange={(event) => setSelection(event.nativeEvent.selection)}
            editable={!locked}
            multiline
            textAlignVertical="top"
            className="h-auto min-h-[240px] py-2"
            accessibilityLabel="Message"
          />
        </View>

        <View className="gap-2">
          {files.map((file) => (
            <View
              key={file.name}
              className="border-border flex-row items-center gap-2 rounded-md border px-3 py-1"
            >
              <Icon as={Paperclip} className="text-muted-foreground size-4" />
              <Text className="min-w-0 flex-1 text-sm" numberOfLines={1}>
                {file.name}
              </Text>
              <Text className="text-muted-foreground text-xs">{sizeLabel(file.size)}</Text>
              <Button
                variant="ghost"
                size="icon"
                disabled={locked}
                onPress={() => setFiles(files.filter((entry) => entry !== file))}
                accessibilityRole="button"
                accessibilityLabel={`Retirer ${file.name}`}
              >
                <Icon as={X} className="size-4" />
              </Button>
            </View>
          ))}
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            disabled={locked || files.length >= MAIL_MAX_ATTACHMENTS}
            onPress={() => void attach()}
            accessibilityRole="button"
            accessibilityLabel="Joindre un fichier"
          >
            <Icon as={Paperclip} className="size-4" />
            <Text>Joindre un fichier</Text>
          </Button>
          {fileError ? <Text className="text-destructive text-xs">{fileError}</Text> : null}
        </View>

        {send.isError ? (
          <Text className="text-destructive text-sm">
            {send.error instanceof Error
              ? send.error.message
              : "Le mail n'a pas pu être envoyé. Réessayez."}
          </Text>
        ) : null}
      </ScrollView>
    </View>
  );
}
