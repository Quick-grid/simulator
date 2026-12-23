param([string]$Address,[string]$Account,[switch]$CheckOnly)
# Private SSH transport only. No router, service, firewall or trust changes.
$ErrorActionPreference='Stop'
if (!$Address -and $CheckOnly) { $Address='192.168.1.2';$Account='quickgrid' }
if (!$CheckOnly) {
 $evidence=Join-Path $PSScriptRoot '../docs/gt3_physics_v3_phase_4_7_2_evidence.json'
 if (!(Test-Path -LiteralPath $evidence) -or (Get-Content -Raw -LiteralPath $evidence|ConvertFrom-Json).status.V3_LEVEL_B -ne 'APPROVED'){
  throw 'Nível B bloqueado. Nenhum encaminhamento aberto.'
 }
 if (!$Address) { $Address=Read-Host 'IPv4 privado do anfitrião' }
 if (!$Account) { $Account=Read-Host 'Conta SSH restrita' }
}
$ip=[Net.IPAddress]::Parse($Address)
$b=$ip.GetAddressBytes()
if ($ip.ToString() -ne $Address -or $b.Length -ne 4 -or !(
 $b[0] -eq 10 -or ($b[0] -eq 172 -and $b[1] -ge 16 -and $b[1] -le 31) -or
 ($b[0] -eq 192 -and $b[1] -eq 168) -or ($b[0] -eq 100 -and $b[1] -ge 64 -and $b[1] -le 127)
)) { throw 'Use um IPv4 privado autorizado da LAN ou VPN.' }
if ($Account -cnotmatch '^[a-zA-Z][a-zA-Z0-9_.-]{0,31}$') {throw 'Conta inválida.'}
$arguments=@('-F','none','-N','-T','-o','StrictHostKeyChecking=yes','-o','BatchMode=yes',
 '-o','ForwardAgent=no','-o','ExitOnForwardFailure=yes','-o','ServerAliveInterval=20','-o','ServerAliveCountMax=3',
 '-o','PasswordAuthentication=no','-o','IdentitiesOnly=yes','-L','127.0.0.1:5237:127.0.0.1:5237',"$Account@$Address")
if ($CheckOnly) { 'Configuração de loopback válida. Nenhuma conexão efetuada.';return }
& ssh.exe @arguments
if ($LASTEXITCODE) {throw 'Falha no transporte privado.'}
