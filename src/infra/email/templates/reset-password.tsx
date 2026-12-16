import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";

interface ResetPasswordTemplateProps {
  name: string;
  resetUrl: string;
  expiresInMinutes: number;
}

/**
 * Template React Email — Recuperação de Senha da Chatuba Store.
 * Desenvolvedor: Luis "BG"
 */
export function ResetPasswordTemplate({
  name,
  resetUrl,
  expiresInMinutes,
}: ResetPasswordTemplateProps) {
  return (
    <Html lang="pt-BR">
      <Head />
      <Preview>Redefina sua senha na Chatuba Store</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Text style={styles.brand}>CHATUBA STORE</Text>
          <Heading style={styles.heading}>Recuperação de senha</Heading>
          <Text style={styles.paragraph}>Olá, {name}.</Text>
          <Text style={styles.paragraph}>
            Recebemos uma solicitação para redefinir a senha da sua conta na Chatuba Store. Clique
            no botão abaixo para criar uma nova senha:
          </Text>
          <Section style={styles.ctaContainer}>
            <Button href={resetUrl} style={styles.button}>
              Redefinir minha senha
            </Button>
          </Section>
          <Text style={styles.notice}>
            Por segurança, este link é de <strong>uso único</strong>, expira em{" "}
            <strong>{expiresInMinutes} minutos</strong> e encerrará todas as suas sessões ativas
            após a troca.
          </Text>
          <Hr style={styles.divider} />
          <Text style={styles.footer}>
            Se você não solicitou a redefinição de senha, ignore este e-mail — sua senha atual
            permanece protegida.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

const styles = {
  body: {
    backgroundColor: "#09090b",
    color: "#fafafa",
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif",
    margin: "0",
    padding: "32px 16px",
  },
  container: {
    backgroundColor: "#18181b",
    border: "1px solid #27272a",
    borderRadius: "12px",
    margin: "0 auto",
    maxWidth: "520px",
    padding: "32px",
  },
  brand: {
    color: "#e11d48",
    fontSize: "12px",
    fontWeight: "800",
    letterSpacing: "0.24em",
    margin: "0 0 16px",
  },
  heading: {
    color: "#fafafa",
    fontSize: "24px",
    fontWeight: "800",
    margin: "0 0 16px",
  },
  paragraph: {
    color: "#d4d4d8",
    fontSize: "15px",
    lineHeight: "24px",
    margin: "0 0 14px",
  },
  ctaContainer: {
    margin: "28px 0",
    textAlign: "center" as const,
  },
  button: {
    backgroundColor: "#e11d48",
    borderRadius: "8px",
    color: "#ffffff",
    display: "inline-block",
    fontSize: "14px",
    fontWeight: "700",
    padding: "14px 28px",
    textDecoration: "none",
    textTransform: "uppercase" as const,
    letterSpacing: "0.08em",
  },
  notice: {
    color: "#a1a1aa",
    fontSize: "13px",
    lineHeight: "20px",
    margin: "0 0 16px",
  },
  divider: {
    borderColor: "#27272a",
    margin: "24px 0",
  },
  footer: {
    color: "#71717a",
    fontSize: "12px",
    lineHeight: "18px",
    margin: "0",
  },
};
