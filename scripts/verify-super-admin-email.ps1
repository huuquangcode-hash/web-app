$ErrorActionPreference = 'Stop'

$envFile = Join-Path $PSScriptRoot '..\.env.local'
$configJson = node "--env-file=$envFile" -e "console.log(JSON.stringify({ project: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, expectedProject: process.env.FIREBASE_EXPECTED_PROJECT_ID || 'web-app-8d1b9', email: process.env.FIREBASE_SUPER_ADMIN_EMAIL || 'huuquangcode@gmail.com', key: process.env.NEXT_PUBLIC_FIREBASE_API_KEY }))"
if ($LASTEXITCODE -ne 0) { throw 'Không đọc được cấu hình Firebase từ .env.local.' }
$config = $configJson | ConvertFrom-Json
$email = $config.email
$project = $config.expectedProject
if ($config.project -ne $project -or -not $config.key) { throw "Cần cấu hình Firebase Web của $project trong .env.local." }

$password = Read-Host "Mật khẩu Firebase của $email" -AsSecureString
$credential = [System.Management.Automation.PSCredential]::new($email, $password)
$api = 'https://identitytoolkit.googleapis.com/v1'
$query = '?key=' + [uri]::EscapeDataString($config.key)

try {
    $login = Invoke-RestMethod -Method Post -ContentType 'application/json' -Uri "$api/accounts:signInWithPassword$query" -Body (@{
        email = $email
        password = $credential.GetNetworkCredential().Password
        returnSecureToken = $true
    } | ConvertTo-Json -Compress)
} catch {
    throw 'Đăng nhập Firebase bằng email và mật khẩu không thành công. Kiểm tra tài khoản và mật khẩu.'
} finally {
    $password.Dispose()
    Remove-Variable -Name password, credential -ErrorAction SilentlyContinue
}

try {
    $result = Invoke-RestMethod -Method Post -ContentType 'application/json' -Uri "$api/accounts:lookup$query" -Body (@{
        idToken = $login.idToken
    } | ConvertTo-Json -Compress)
    $account = $result.users | Where-Object { $_.email -eq $email } | Select-Object -First 1
    if (-not $account) { throw 'Không tìm thấy tài khoản Super Admin trong phản hồi Firebase.' }
    if ($account.emailVerified -eq $true) {
        Write-Output "Email đã xác minh. FIREBASE_SUPER_ADMIN_UID=$($account.localId)"
        return
    }

    $null = Invoke-RestMethod -Method Post -ContentType 'application/json' -Uri "$api/accounts:sendOobCode$query" -Body (@{
        requestType = 'VERIFY_EMAIL'
        idToken = $login.idToken
    } | ConvertTo-Json -Compress)
    Write-Output "Firebase đã gửi thư xác minh tới $email. Mở liên kết trong thư rồi chạy lại lệnh để lấy UID."
} finally {
    Remove-Variable -Name login -ErrorAction SilentlyContinue
}
