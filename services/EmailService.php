<?php
// services/EmailService.php - Caminho Corrigido (Raiz)

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\SMTP;
use PHPMailer\PHPMailer\Exception;

class EmailService {
    
    private $mail;
    private $isReady = false;

    public function __construct() {
        // --- AJUSTE DE CAMINHO AQUI ---
        // Sai de 'services', volta pra raiz, e entra em 'mailer'
        $mailerPath = __DIR__ . '/../mailer/';

        // Verifica arquivos antes de tentar carregar (Evita Erro 500)
        if (!file_exists($mailerPath . 'Exception.php') ||
            !file_exists($mailerPath . 'PHPMailer.php') ||
            !file_exists($mailerPath . 'SMTP.php')) {
            
            // Loga o erro no servidor para você saber o que houve
            error_log("EmailService Crítico: Arquivos não encontrados em $mailerPath");
            return;
        }

        // Carrega as dependências
        require_once $mailerPath . 'Exception.php';
        require_once $mailerPath . 'PHPMailer.php';
        require_once $mailerPath . 'SMTP.php';
        
        // Garante que o config.php está carregado para pegar as senhas
        if (!defined('SMTP_HOST')) {
            if (file_exists(__DIR__ . '/../config.php')) {
                require_once __DIR__ . '/../config.php';
            }
        }

        $this->isReady = true;
        $this->mail = new PHPMailer(true);
        
        try {
            // Configurações do Servidor
            $this->mail->isSMTP();
            $this->mail->Host       = defined('SMTP_HOST') ? SMTP_HOST : '';
            $this->mail->SMTPAuth   = true;
            $this->mail->Username   = defined('SMTP_USER') ? SMTP_USER : '';
            $this->mail->Password   = defined('SMTP_PASS') ? SMTP_PASS : '';
            $this->mail->SMTPSecure = PHPMailer::ENCRYPTION_SMTPS;
            $this->mail->Port       = defined('SMTP_PORT') ? SMTP_PORT : 465;
            $this->mail->CharSet    = 'UTF-8';

            // Remetente
            $this->mail->setFrom($this->mail->Username, 'Equipe Prontai');
        } catch (Exception $e) {
            error_log("Erro Config Mailer: " . $this->mail->ErrorInfo);
        }
    }

    public function sendNewsletter($recipients, $subject, $htmlContent) {
        if (!$this->isReady) {
            return ['success' => false, 'error' => 'Erro interno: Biblioteca de e-mail não encontrada.'];
        }

        try {
            $this->mail->clearAddresses();
            $this->mail->clearBCCs();

            $this->mail->isHTML(true);
            $this->mail->Subject = $subject;
            $this->mail->Body    = $htmlContent;
            $this->mail->AltBody = strip_tags($htmlContent);

            // Envia para o próprio remetente (no campo 'Para')
            $this->mail->addAddress($this->mail->Username, 'Prontai Newsletter');
            
            // Adiciona todos os usuários em Cópia Oculta (BCC)
            foreach ($recipients as $email) {
                $this->mail->addBCC($email);
            }

            $this->mail->send();
            return ['success' => true];
        } catch (Exception $e) {
            return ['success' => false, 'error' => $this->mail->ErrorInfo];
        }
    }
}