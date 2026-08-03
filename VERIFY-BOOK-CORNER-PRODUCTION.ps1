param(
    [string]$BaseUrl = "https://newbooks.co.za"
)

$ErrorActionPreference = "Stop"
$base = $BaseUrl.TrimEnd('/')

function Get-Response {
    param(
        [string]$Url,
        [string]$Method = "GET"
    )

    try {
        return Invoke-WebRequest -Uri $Url -Method $Method -UseBasicParsing -MaximumRedirection 5
    } catch {
        if ($_.Exception.Response) {
            return $_.Exception.Response
        }
        throw
    }
}

$checks = New-Object System.Collections.Generic.List[object]

function Add-Check {
    param([string]$Name, [bool]$Passed, [string]$Observed)
    $checks.Add([pscustomobject]@{
        Check = $Name
        Status = if ($Passed) { "PASS" } else { "FAIL" }
        Observed = $Observed
    })
}

Write-Host "`nBOOK CORNER - PRODUCTION VERIFICATION" -ForegroundColor Cyan
Write-Host $base

$home = Get-Response "$base/"
Add-Check "Storefront returns HTTP 200" ($home.StatusCode -eq 200) ([string]$home.StatusCode)
Add-Check "HTTPS is active" ($home.BaseResponse.ResponseUri.Scheme -eq "https") ($home.BaseResponse.ResponseUri.AbsoluteUri)
Add-Check "X-Content-Type-Options" ($home.Headers['X-Content-Type-Options'] -eq 'nosniff') ([string]$home.Headers['X-Content-Type-Options'])
Add-Check "X-Frame-Options" ($home.Headers['X-Frame-Options'] -eq 'DENY') ([string]$home.Headers['X-Frame-Options'])
Add-Check "Referrer-Policy" ([string]$home.Headers['Referrer-Policy'] -eq 'strict-origin-when-cross-origin') ([string]$home.Headers['Referrer-Policy'])

$health = Get-Response "$base/api/health"
$healthText = if ($health.Content) { [string]$health.Content } else { "" }
Add-Check "Health endpoint" ($health.StatusCode -eq 200 -and $healthText -match '"status"\s*:\s*"ok"') ([string]$health.StatusCode)

$robots = Get-Response "$base/robots.txt"
$robotsText = if ($robots.Content) { [string]$robots.Content } else { "" }
Add-Check "robots.txt available" ($robots.StatusCode -eq 200) ([string]$robots.StatusCode)
Add-Check "Admin excluded from crawlers" ($robotsText -match 'Disallow:\s*/admin/') ($(if ($robotsText -match 'Disallow:\s*/admin/') { 'present' } else { 'missing' }))
Add-Check "Downloads excluded from crawlers" ($robotsText -match 'Disallow:\s*/download/') ($(if ($robotsText -match 'Disallow:\s*/download/') { 'present' } else { 'missing' }))

$sitemap = Get-Response "$base/sitemap.xml"
Add-Check "sitemap.xml available" ($sitemap.StatusCode -eq 200) ([string]$sitemap.StatusCode)

$admin = Get-Response "$base/admin/login"
Add-Check "Admin login available" ($admin.StatusCode -eq 200) ([string]$admin.StatusCode)
Add-Check "Admin noindex header" ([string]$admin.Headers['X-Robots-Tag'] -match 'noindex') ([string]$admin.Headers['X-Robots-Tag'])

$invalidToken = ('0' * 64)
$download = Get-Response "$base/download/$invalidToken"
Add-Check "Invalid delivery token is rejected" ([int]$download.StatusCode -in @(404,410)) ([string]$download.StatusCode)

$checks | Format-Table -AutoSize

if ($checks.Status -contains 'FAIL') {
    throw "One or more production checks failed. Do not launch yet."
}

Write-Host "`nAutomated production checks passed." -ForegroundColor Green
Write-Host "Complete the manual admin, order, payment and protected-download test before launch." -ForegroundColor Yellow
