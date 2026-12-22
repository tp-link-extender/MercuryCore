$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

# Bun may inherit another PowerShell version's module path.
Import-Module (Join-Path $PSHOME "Modules/Microsoft.PowerShell.Utility")
Import-Module (Join-Path $PSHOME "Modules/Microsoft.PowerShell.Archive")

$version = "9.1"
$archiveName = "ffmpeg-$version-essentials_build.zip"
$sha256 = "b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd"
# Published asset checksum: https://github.com/GyanD/codexffmpeg/releases/expanded_assets/9.1
$url = "https://github.com/GyanD/codexffmpeg/releases/download/$version/$archiveName"
$tools = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot "../.tools"))
$destination = Join-Path $tools "ffmpeg"
$staging = Join-Path $tools ("ffmpeg-setup-" + [Guid]::NewGuid().ToString("N"))
$archive = Join-Path $staging $archiveName

New-Item -ItemType Directory -Path $staging -Force | Out-Null
try {
	Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $archive
	if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $sha256) {
		throw "FFmpeg archive checksum mismatch"
	}
	Expand-Archive -LiteralPath $archive -DestinationPath $staging
	$source = Join-Path $staging "ffmpeg-$version-essentials_build"
	New-Item -ItemType Directory -Path $destination -Force | Out-Null
	foreach ($file in @("bin/ffmpeg.exe", "bin/ffprobe.exe", "LICENSE")) {
		$original = Join-Path $source $file
		$installed = Join-Path $destination ([IO.Path]::GetFileName($file))
		if ((Test-Path -LiteralPath $installed -PathType Leaf) -and
			(Get-FileHash -LiteralPath $installed).Hash -eq (Get-FileHash -LiteralPath $original).Hash) {
			continue
		}
		Copy-Item -LiteralPath $original -Destination $installed -Force
	}
	Write-Host "FFmpeg $version installed in $destination"
} finally {
	$resolvedStaging = (Resolve-Path -LiteralPath $staging).Path
	if ([IO.Path]::GetDirectoryName($resolvedStaging) -eq $tools) {
		Remove-Item -LiteralPath $resolvedStaging -Recurse -Force
	}
}
