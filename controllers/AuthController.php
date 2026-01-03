<?php
// controllers/AuthController.php
require_once __DIR__ . '/BaseController.php';

class AuthController extends BaseController {

    public function handle($action) {
        switch ($action) {
            case 'login':           $this->login(); break;
            case 'register':        $this->register(); break;
            case 'check_session':   $this->checkSession(); break;
            case 'logout':          $this->logout(); break;
            case 'get_profile':     $this->getProfile(); break;
            case 'update_profile':  $this->updateProfile(); break;
            case 'upload_avatar':   $this->uploadAvatar(); break;
            case 'get_csrf':        $this->getCsrf(); break;
            case 'get_oauth_url':   $this->getOAuthUrl(); break;
            case 'oauth_callback':  $this->oauthCallback(); break;
            case 'complete_onboarding': $this->completeOnboarding(); break;
        }
    }

    private function getCsrf() {
        echo json_encode(['token' => $_SESSION['csrf_token'] ?? '']);
        exit;
    }

    private function login() {
        $this->checkRateLimit('login', 5, 300);
        $email = $this->input['email'] ?? '';
        $pass = $this->input['password'] ?? '';

        $stmt = $this->conn->prepare("SELECT id, first_name, last_name, username, role, password, birth_date FROM users WHERE email = ?");
        $stmt->execute([$email]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($user && password_verify($pass, $user['password'])) {
            $this->setSession($user);
            $this->sendJson(['success' => true, 'is_admin' => ($user['role'] === 'admin')]);
        } else {
            $this->sendJson(['success' => false, 'message' => 'Credenciais inválidas']);
        }
    }

    private function checkSession() {
        $responseUser = null;
        if ($this->isLoggedIn()) {
            $uid = $this->getUserId();
            $stmt = $this->conn->prepare("SELECT id, first_name, last_name, username, role, avatar, birth_date FROM users WHERE id = ?");
            $stmt->execute([$uid]);
            $userData = $stmt->fetch(PDO::FETCH_ASSOC);
            
            if ($userData) {
                $responseUser = $userData;
                $responseUser['is_admin'] = ($userData['role'] === 'admin');
                
                // Atualiza sessão silenciosamente
                if (session_status() === PHP_SESSION_ACTIVE) {
                    $_SESSION['user_birth_date'] = $userData['birth_date'];
                    $_SESSION['user_role'] = $userData['role'];
                }
            }
        }
        
        $this->sendJson([
            'logged_in' => $this->isLoggedIn(),
            'user' => $responseUser,
            'csrf_token' => $_SESSION['csrf_token'] ?? ''
        ]);
    }

    private function getProfile() {
        if (!$this->isLoggedIn()) $this->sendJson(['error' => 'Login necessário'], 401);

        $uid = $this->getUserId();
        
        // Seleciona todos os dados editáveis do perfil
        $stmt = $this->conn->prepare("SELECT id, first_name, last_name, username, email, bio, birth_date, social_links, avatar, role FROM users WHERE id = ?");
        $stmt->execute([$uid]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($user) {
            // Decodifica os links sociais para JSON (se estiverem como string no banco)
            $user['social_links'] = json_decode($user['social_links'] ?? '{}');
            
            $this->sendJson(['success' => true, 'data' => $user]);
        } else {
            $this->sendJson(['error' => 'Usuário não encontrado'], 404);
        }
    }

    public function uploadAvatar() {
        if (!$this->isLoggedIn()) {
            $this->sendJson(['error' => 'Não autorizado'], 401);
        }

        if (!isset($_FILES['avatar']) || $_FILES['avatar']['error'] !== UPLOAD_ERR_OK) {
            $this->sendJson(['error' => 'Nenhum arquivo enviado ou erro no upload.'], 400);
        }

        $file = $_FILES['avatar'];
        $userId = $this->getUserId();
        
        // 1. Validações
        $allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $mime = $finfo->file($file['tmp_name']);

        if (!in_array($mime, $allowedTypes)) {
            $this->sendJson(['error' => 'Apenas JPG, PNG ou WEBP são permitidos.'], 400);
        }

        // 2. Prepara diretório (cria se não existir)
        $uploadDir = __DIR__ . '/../uploads/avatars/';
        if (!is_dir($uploadDir)) {
            mkdir($uploadDir, 0755, true);
        }

        // 3. Gera nome único (hash do user_id + time para evitar cache)
        $ext = pathinfo($file['name'], PATHINFO_EXTENSION);
        $fileName = 'user_' . $userId . '_' . time() . '.' . $ext;
        $targetPath = $uploadDir . $fileName;

        // 4. Move o arquivo
        if (move_uploaded_file($file['tmp_name'], $targetPath)) {
            // URL pública para salvar no banco
            $publicUrl = BASE_URL . 'uploads/avatars/' . $fileName;

            try {
                // Atualiza no Banco
                $stmt = $this->conn->prepare("UPDATE users SET avatar = ? WHERE id = ?");
                $stmt->execute([$publicUrl, $userId]);

                // Atualiza sessão se necessário
                $_SESSION['user_avatar'] = $publicUrl;

                $this->sendJson([
                    'success' => true,
                    'new_avatar_url' => $publicUrl
                ]);
            } catch (Exception $e) {
                // Se der erro no banco, tenta apagar a imagem enviada para não acumular lixo
                @unlink($targetPath);
                $this->sendJson(['error' => 'Erro ao salvar no banco de dados.'], 500);
            }
        } else {
            $this->sendJson(['error' => 'Falha ao mover o arquivo.'], 500);
        }
    }

    private function updateProfile() {
        if (!$this->isLoggedIn()) $this->sendJson(['error' => 'Login necessário'], 401);
        
        $uid = $this->getUserId();
        $fname = $this->input['first_name'] ?? '';
        $lname = $this->input['last_name'] ?? '';
        $uname = $this->input['username'] ?? '';
        $bdate = !empty($this->input['birth_date']) ? $this->input['birth_date'] : null;
        $bio = $this->input['bio'] ?? '';
        $socials = isset($this->input['social_links']) ? json_encode($this->input['social_links']) : '{}'; // JSON Bruto pois já sanitizamos antes

        if (empty($fname) || empty($uname)) $this->sendJson(['error' => 'Nome e Usuário são obrigatórios.'], 400);

        // Verifica unicidade
        $check = $this->conn->prepare("SELECT id FROM users WHERE username = ? AND id != ?");
        $check->execute([$uname, $uid]);
        if($check->fetch()) $this->sendJson(['error' => 'Este nome de usuário já está em uso.'], 400);

        $sql = "UPDATE users SET first_name=?, last_name=?, username=?, birth_date=?, bio=?, social_links=? WHERE id=?";
        $this->conn->prepare($sql)->execute([$fname, $lname, $uname, $bdate, $bio, $socials, $uid]);

        // Atualiza sessão
        $_SESSION['user_first_name'] = $fname;
        $_SESSION['user_last_name'] = $lname;
        $_SESSION['user_username'] = $uname;
        $_SESSION['user_birth_date'] = $bdate;
        session_write_close();

        $this->sendJson(['success' => true]);
    }
    
    // --- MÉTODO COMPLETE ONBOARDING ---
    public function completeOnboarding() {
        // 1. Limpa qualquer lixo de buffer anterior (Resolve erro de JSON inválido no JS)
        if (ob_get_length()) ob_clean(); 
        header('Content-Type: application/json');

        if (!isset($_SESSION['user_id'])) {
            echo json_encode(['success' => false, 'error' => 'Sessão expirada.']);
            exit;
        }

        $input = json_decode(file_get_contents('php://input'), true);

        // --- MAPEAMENTO DOS DADOS (CamelCase JS -> Variaveis PHP) ---
        $firstName = isset($input['firstName']) ? trim($input['firstName']) : '';
        $lastName  = isset($input['lastName']) ? trim($input['lastName']) : '';
        $username  = isset($input['username']) ? trim($input['username']) : '';
        $birthDate = isset($input['birthDate']) ? trim($input['birthDate']) : null;

        if (empty($firstName) || empty($lastName) || empty($username) || empty($birthDate)) {
            echo json_encode(['success' => false, 'error' => 'Preencha todos os campos.']);
            exit;
        }

        if (!preg_match('/^[a-zA-Z0-9_]+$/', $username)) {
            echo json_encode(['success' => false, 'error' => 'Username inválido.']);
            exit;
        }

        try {
            // Verifica duplicidade
            $stmtCheck = $this->conn->prepare("SELECT id FROM users WHERE username = ? AND id != ?");
            $stmtCheck->execute([$username, $_SESSION['user_id']]);
            if ($stmtCheck->rowCount() > 0) {
                echo json_encode(['success' => false, 'error' => 'Username já existe.']);
                exit;
            }

            // Atualiza
            $sql = "UPDATE users SET first_name = ?, last_name = ?, username = ?, birth_date = ?, onboarding_completed = 1 WHERE id = ?";
            $stmt = $this->conn->prepare($sql);
            $success = $stmt->execute([$firstName, $lastName, $username, $birthDate, $_SESSION['user_id']]);

            if ($success) {
                // Atualiza Sessão
                $_SESSION['user_first_name'] = $firstName;
                $_SESSION['user_last_name'] = $lastName;
                $_SESSION['user_username'] = $username;
                
                if (isset($_SESSION['user'])) {
                    $_SESSION['user']['first_name'] = $firstName;
                    $_SESSION['user']['last_name'] = $lastName;
                    $_SESSION['user']['username'] = $username;
                    $_SESSION['user']['onboarding_completed'] = 1;
                }
                $_SESSION['onboarding_completed'] = 1;

                echo json_encode(['success' => true]);
                exit;
            } else {
                echo json_encode(['success' => false, 'error' => 'Erro no banco.']);
                exit;
            }

        } catch (Exception $e) {
            echo json_encode(['success' => false, 'error' => 'Erro interno.']);
            exit;
        }
    }

    private function logout() {
        session_destroy();
        $this->sendJson(['success' => true]);
    }

    private function register() {
        $email = $this->input['email'] ?? '';
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) $this->sendJson(['success'=>false, 'message'=>'Email inválido']);
        
        $stmt = $this->conn->prepare("SELECT id FROM users WHERE email = ?");
        $stmt->execute([$email]);
        if ($stmt->fetch()) $this->sendJson(['success'=>false, 'message'=>'Email já existe']);

        $hash = password_hash($this->input['password'], PASSWORD_DEFAULT);
        $this->conn->prepare("INSERT INTO users (first_name, last_name, username, email, password, role, created_at) VALUES (?, ?, ?, ?, ?, 'user', NOW())")
             ->execute([$this->input['first_name'] ?? '', $this->input['last_name'] ?? '', $this->input['username'] ?? '', $email, $hash]);
        
        // Pegue o ID gerado (Você vai precisar dele)
        $newId = $this->conn->lastInsertId();

        // --- GATILHO DE NOTIFICAÇÃO (ADICIONAR) ---
        require_once __DIR__ . '/NotificationController.php';
        NotificationController::create(
            $this->conn,
            $newId,
            "Bem-vindo ao Prontai! 🎉",
            "Estamos muito felizes em ter você aqui. Explore, crie e compartilhe!",
            "success",
            "/dashboard/perfil" // Leva para completar o perfil
        );
        // ------------------------------------------
        
        $this->sendJson(['success' => true]);
    }

    // --- OAUTH ---
    private function getOAuthUrl() {
        $provider = $this->input['provider'] ?? '';
        $baseUrl = rtrim(BASE_URL, '/'); 
        $redirectUri = $baseUrl . '/api.php?action=oauth_callback&provider=' . $provider;
        
        $url = '';
        if ($provider === 'google') {
            $params = [
                'client_id' => GOOGLE_CLIENT_ID,
                'redirect_uri' => $redirectUri,
                'response_type' => 'code',
                'scope' => 'email profile',
                'access_type' => 'online'
            ];
            $url = "https://accounts.google.com/o/oauth2/v2/auth?" . http_build_query($params);
        } elseif ($provider === 'discord') {
            $params = [
                'client_id' => DISCORD_CLIENT_ID,
                'redirect_uri' => $redirectUri,
                'response_type' => 'code',
                'scope' => 'identify email'
            ];
            $url = "https://discord.com/api/oauth2/authorize?" . http_build_query($params);
        }

        if ($url) $this->sendJson(['url' => $url]);
        else $this->sendJson(['error' => 'Provedor inválido'], 400);
    }

    private function oauthCallback() {
        $provider = $this->input['provider'] ?? '';
        $code = $this->input['code'] ?? '';
        $baseUrl = rtrim(BASE_URL, '/');
        $redirectUri = $baseUrl . '/api.php?action=oauth_callback&provider=' . $provider;

        if (!$code || !$provider) { header("Location: $baseUrl/?error=auth_failed"); exit; }

        $userInfo = null;

        if ($provider === 'google') {
            $tokenRes = $this->httpPost('https://oauth2.googleapis.com/token', [
                'client_id' => GOOGLE_CLIENT_ID, 
                'client_secret' => GOOGLE_CLIENT_SECRET, 
                'redirect_uri' => $redirectUri, 
                'grant_type' => 'authorization_code', 
                'code' => $code
            ]);
            
            if (empty($tokenRes['access_token'])) { header("Location: $baseUrl/?error=google_token"); exit; }
            $userRes = $this->httpGet('https://www.googleapis.com/oauth2/v2/userinfo', ["Authorization: Bearer " . $tokenRes['access_token']]);
            
            if (!empty($userRes['email'])) {
                $userInfo = [
                    'email' => $userRes['email'], 
                    'first_name' => $userRes['given_name'] ?? '', 
                    'last_name' => $userRes['family_name'] ?? '', 
                    'username' => explode('@', $userRes['email'])[0], 
                    'avatar' => $userRes['picture'] ?? ''
                ];
            }
        } elseif ($provider === 'discord') {
            $tokenRes = $this->httpPost('https://discord.com/api/oauth2/token', [
                'client_id' => DISCORD_CLIENT_ID, 
                'client_secret' => DISCORD_CLIENT_SECRET, 
                'grant_type' => 'authorization_code', 
                'code' => $code, 
                'redirect_uri' => $redirectUri
            ]);

            if (empty($tokenRes['access_token'])) { header("Location: $baseUrl/?error=discord_token"); exit; }
            $userRes = $this->httpGet('https://discord.com/api/users/@me', ["Authorization: Bearer " . $tokenRes['access_token']]);
            
            if (!empty($userRes['email'])) {
                $avatarUrl = !empty($userRes['avatar']) 
                    ? "https://cdn.discordapp.com/avatars/{$userRes['id']}/{$userRes['avatar']}." . (strpos($userRes['avatar'], 'a_') === 0 ? 'gif' : 'png') 
                    : '';
                $userInfo = [
                    'email' => $userRes['email'], 
                    'first_name' => $userRes['global_name'] ?? $userRes['username'], 
                    'last_name' => '', 
                    'username' => $userRes['username'], 
                    'avatar' => $avatarUrl
                ];
            }
        }

        if ($userInfo) {
            $this->finalizeSocialLogin($userInfo, $baseUrl);
        } else { 
            header("Location: $baseUrl/?error=auth_no_data"); 
            exit; 
        }
    }

    private function finalizeSocialLogin($userInfo, $baseUrl) {
        $stmt = $this->conn->prepare("SELECT id, role, first_name, last_name, username, birth_date FROM users WHERE email = ?");
        $stmt->execute([$userInfo['email']]);
        $existingUser = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($existingUser) {
            $this->setSession($existingUser);
        } else {
            $randomPass = password_hash(bin2hex(random_bytes(16)), PASSWORD_DEFAULT);
            $baseUser = $userInfo['username'];
            $checkUser = $this->conn->prepare("SELECT id FROM users WHERE username = ?");
            $checkUser->execute([$baseUser]);
            if ($checkUser->fetch()) { $baseUser .= rand(100,999); }

            $sql = "INSERT INTO users (first_name, last_name, username, email, password, role, avatar, created_at) VALUES (?, ?, ?, ?, ?, 'user', ?, NOW())";
            $this->conn->prepare($sql)->execute([$userInfo['first_name'], $userInfo['last_name'], $baseUser, $userInfo['email'], $randomPass, $userInfo['avatar']]);
            
            $newUser = [
                'id' => $this->conn->lastInsertId(),
                'role' => 'user',
                'first_name' => $userInfo['first_name'],
                'last_name' => $userInfo['last_name'],
                'username' => $baseUser,
                'birth_date' => null
            ];
            $this->setSession($newUser);
        }
        
        session_write_close();
        header("Location: $baseUrl/dashboard"); 
        exit;
    }

    private function setSession($user) {
        $_SESSION['user_logged_in'] = true;
        $_SESSION['user_id'] = $user['id'];
        $_SESSION['user_role'] = $user['role'];
        $_SESSION['user_first_name'] = $user['first_name'];
        $_SESSION['user_last_name'] = $user['last_name'];
        $_SESSION['user_username'] = $user['username'];
        $_SESSION['user_birth_date'] = $user['birth_date'] ?? null;
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
}