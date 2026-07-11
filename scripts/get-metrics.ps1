# get-metrics.ps1
# Fetches live system metrics continuously
# Outputs JSON lines every 1 second until terminated

$ErrorActionPreference = "SilentlyContinue"

while ($true) {
    # CPU - try Get-Counter first, fallback to WMI
    $cpuValue = 0
    try {
        $counter = Get-Counter '\Processor Information(_Total)\% Processor Time' -SampleInterval 1 -MaxSamples 1 -ErrorAction Stop
        if ($counter -and $counter.CounterSamples) {
            $cpuValue = [math]::Round($counter.CounterSamples[0].CookedValue, 1)
        }
    } catch {
        # Fallback to WMI
        $cpuLoad = (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average
        if ($null -ne $cpuLoad) {
            $cpuValue = [math]::Round([double]$cpuLoad, 1)
        }
    }

    # RAM - always available via CIM
    $os = Get-CimInstance Win32_OperatingSystem
    $totalMem = [math]::Round($os.TotalVisibleMemorySize / 1MB, 2)
    $freeMem = [math]::Round($os.FreePhysicalMemory / 1MB, 2)
    $usedMem = [math]::Round($totalMem - $freeMem, 2)
    $ramPct = if ($totalMem -gt 0) { [math]::Round(($usedMem / $totalMem) * 100, 1) } else { 0 }

    # Per-disk metrics via WMI (always works, no admin required)
    $disks = @{}
    Get-CimInstance Win32_PerfFormattedData_PerfDisk_LogicalDisk | ForEach-Object {
        $drive = $_.Name
        # Only include hard drives (C:, D:, etc.) - exclude _Total
        if ($drive -match '^[A-Z]:$') {
            $disks[$drive] = @{
                reads   = [math]::Round($_.DiskReadBytesPerSec, 0)
                writes  = [math]::Round($_.DiskWriteBytesPerSec, 0)
                time    = [math]::Round($_.PercentDiskTime, 1)
                latency = [math]::Round($_.AvgDiskSecPerTransfer * 1000, 2)
            }
        }
    }

    # Build output object
    $output = @{
        timestamp = (Get-Date).ToString("o")
        cpu       = $cpuValue
        ram       = @{
            used  = $usedMem
            total = $totalMem
            pct   = $ramPct
        }
        disks = $disks
    }

    $output | ConvertTo-Json -Compress

    Start-Sleep -Seconds 1
}