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

interface VerifyEmailTemplateProps {
  name: string;
  verificationUrl: string;
  expiresInMinutes: number;
}

/**
 * Template React Email — Confirmação de Cadastro da Chatuba Store.
 * Desenvolvedor: Luis "BG"
 */
export function VerifyEmailTemplate({
  name,
  verificationUrl,
  expiresInMinutes,
}: VerifyEmailTemplateProps) {
  return (
    <Html lang="pt-BR">
      <Head />
      <Preview>Confirme seu e-mail para ativar sua conta na Chatuba Store</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Text style={styles.brand}>CHATUBA STORE</Text>
          <Heading style={styles.heading}>Confirme seu e-mail</Heading>
          <Text style={styles.paragraph}>Salve, {name}!</Text>
          <Text style={styles.paragraph}>
            Para proteger sua conta e liberar o acesso aos drops e ao checkout da Chatuba Store,
            confirme seu endereço de e-mail clicando no botão abaixo:
          </Text>
          <Section style={styles.ctaContainer}>
            <Button href={verificationUrl} style={styles.button}>
              Confirmar meu e-mail
            </Button>
          </Section>
          <Text style={styles.notice}>
            Este link é de <strong>uso único</strong> e expira em{" "}
            <strong>{expiresInMinutes} minutos</strong>.
          </Text>
          <Hr style={styles.divider} />
          <Text style={styles.footer}>
            Se você não criou uma conta na Chatuba Store, ignore este e-mail com segurança.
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
