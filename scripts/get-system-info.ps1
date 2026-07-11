# get-system-info.ps1
# Fetches static system information (winfetch-style)
# Writes JSON to a file path passed as the first argument

$ErrorActionPreference = "SilentlyContinue"

$outFile = $args[0]

# OS Info
$os = Get-CimInstance Win32_OperatingSystem
$cpu = Get-CimInstance Win32_Processor
$gpu = Get-CimInstance Win32_VideoController
$mb = Get-CimInstance Win32_BaseBoard

# Format uptime nicely
$uptime = [TimeSpan]::FromSeconds([int]($os.TotalUptime.TotalSeconds))
$uptimeStr = if ($uptime.Days -gt 0) {
    "$($uptime.Days)d $($uptime.Hours)h $($uptime.Minutes)m"
} else {
    "$($uptime.Hours)h $($uptime.Minutes)m"
}

# Memory in GB
$totalMemGB = [math]::Round($os.TotalVisibleMemorySize / 1MB, 2)

# Shell detection
$shell = Split-Path $env:ComSpec -Leaf

# Build result object
$result = @{
    hostname     = $env:COMPUTERNAME
    os           = "$($os.Caption) $($os.OSArchitecture)"
    kernel       = (Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\" -Name CurrentBuild).CurrentBuild
    uptime       = $uptimeStr
    cpu          = $cpu.Name
    cpuCores     = $cpu.NumberOfCores
    cpuThreads   = $cpu.NumberOfLogicalProcessors
    gpu          = $gpu.Name
    motherboard  = "$($mb.Manufacturer) $($mb.Product)"
    shell        = $shell
    totalMemory  = $totalMemGB
}

$result | ConvertTo-Json -Compress | Set-Content -Path $outFile -Encoding UTF8