import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { controlHeight, fontSize, fontWeight, lineHeight, radius, spacing } from "@jc/design";
import { Sparkles } from "lucide-react-native";
import { FONT_FAMILY } from "@/shared/lib/fonts";
import { useTheme } from "@/shared/providers/theme-provider";
import { CodeStep } from "./components/CodeStep";
import { EmailStep } from "./components/EmailStep";
import { useSignIn } from "./hooks/use-sign-in";

/**
 * Connexion en deux temps : e-mail puis code à usage unique (§6.1).
 *
 * Inscription et reconnexion suivent exactement le même parcours — il n'y a
 * pas d'écran « créer un compte » distinct, ce qui est le standard des apps
 * de référence du §4.2 et évite à l'utilisateur d'avoir à savoir s'il possède
 * déjà un compte.
 */
export function SignInScreen() {
  const { palette } = useTheme();
  const signIn = useSignIn();

  const isBusy = signIn.status !== "idle";
  const idle = !signIn.canSubmit && !isBusy;
  const actionLabel = signIn.step === "email" ? "Recevoir un code" : "Se connecter";

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: palette.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.content}>
          {/* L'étincelle de l'écran d'accueil : la première chose qu'on voit
              de l'app porte déjà sa marque. */}
          <View style={[styles.logo, { backgroundColor: palette.accent }]} aria-hidden>
            <Sparkles size={24} color={palette.accentText} />
          </View>
          <Text style={[styles.title, { color: palette.text }]} accessibilityRole="header">
            Jean-Claude
          </Text>
          <Text style={[styles.subtitle, { color: palette.textMuted }]}>
            {signIn.step === "email"
              ? "Entrez votre adresse e-mail pour recevoir un code de connexion."
              : `Nous avons envoyé un code à ${signIn.sentTo}. Il reste valable 15 minutes.`}
          </Text>

          {signIn.step === "email" ? (
            <EmailStep
              value={signIn.email}
              onChange={signIn.setEmail}
              onSubmit={signIn.submit}
              editable={!isBusy}
            />
          ) : (
            <CodeStep
              value={signIn.code}
              onChange={signIn.setCode}
              onSubmit={signIn.submit}
              onResend={signIn.resend}
              onChangeEmail={signIn.changeEmail}
              resendIn={signIn.resendIn}
              editable={!isBusy}
            />
          )}

          {/* `role="alert"` fait annoncer le message par le lecteur d'écran
              sans qu'il ait à revenir dessus. */}
          {signIn.error ? (
            <Text style={[styles.message, { color: palette.danger }]} accessibilityRole="alert">
              {signIn.error}
            </Text>
          ) : null}
          {signIn.notice && !signIn.error ? (
            <Text style={[styles.message, { color: palette.success }]} accessibilityRole="alert">
              {signIn.notice}
            </Text>
          ) : null}

          <Pressable
            style={({ pressed }) => [
              styles.button,
              // En attente d'une adresse : gris lisible plutôt que l'azur à 50 %,
              // qui tombait à 1,9:1 sous le texte blanc. Pendant l'envoi, le
              // bouton garde sa couleur : la roue dit qu'il travaille.
              {
                backgroundColor: idle ? palette.border : palette.accent,
                opacity: pressed && !idle ? 0.85 : 1,
              },
            ]}
            onPress={signIn.submit}
            disabled={!signIn.canSubmit || isBusy}
            accessibilityRole="button"
            accessibilityState={{ disabled: !signIn.canSubmit || isBusy, busy: isBusy }}
            accessibilityLabel={actionLabel}
          >
            {isBusy ? (
              <ActivityIndicator color={palette.accentText} />
            ) : (
              <Text
                style={[
                  styles.buttonLabel,
                  { color: idle ? palette.textMuted : palette.accentText },
                ]}
              >
                {actionLabel}
              </Text>
            )}
          </Pressable>

          <Text style={[styles.legal, { color: palette.textMuted }]}>
            Aucun mot de passe à créer ni à retenir : le code reçu par e-mail suffit.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: "center" },
  content: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
    gap: spacing.lg,
    // Borne la largeur sur grand écran : un formulaire étiré sur 1400 px est
    // illisible, et la même vue sert le web et le desktop.
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
  logo: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
  },
  title: {
    fontFamily: FONT_FAMILY,
    fontSize: fontSize.xxl,
    fontWeight: fontWeight.bold,
    textAlign: "center",
  },
  subtitle: {
    fontFamily: FONT_FAMILY,
    fontSize: fontSize.md,
    textAlign: "center",
    lineHeight: lineHeight.md,
  },
  message: {
    fontFamily: FONT_FAMILY,
    fontSize: fontSize.sm,
    textAlign: "center",
    lineHeight: lineHeight.sm,
  },
  button: {
    height: controlHeight.touch,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonLabel: { fontFamily: FONT_FAMILY, fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  legal: {
    fontFamily: FONT_FAMILY,
    fontSize: fontSize.xs,
    textAlign: "center",
    lineHeight: lineHeight.xs,
  },
});
