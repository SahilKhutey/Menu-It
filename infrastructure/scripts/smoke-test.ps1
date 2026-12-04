param(
    [Parameter(Mandatory = $true)]
    [string]$ApiBaseUrl,

    [Parameter(Mandatory = $true)]
    [string]$WebBaseUrl,

    [Parameter(Mandatory = $true)]
    [string]$AdminBaseUrl
)

$ErrorActionPreference = "Stop"

function Test-HttpEndpoint {
    param(
        [string]$Name,
        [string]$Url
    )

    Write-Host "Checking $Name : $Url"

    $response = Invoke-WebRequest `
        -Uri $Url `
        -Method GET `
        -TimeoutSec 15 `
        -UseBasicParsing

    if ($response.StatusCode -lt 200 -or $response.StatusCode -ge 400) {
        throw "$Name returned HTTP $($response.StatusCode)"
    }

    Write-Host "$Name returned HTTP $($response.StatusCode)"
}

Test-HttpEndpoint -Name "API health" -Url "$ApiBaseUrl/api/v1/health"
Test-HttpEndpoint -Name "Web application" -Url $WebBaseUrl
Test-HttpEndpoint -Name "Admin application" -Url $AdminBaseUrl

Write-Host "Smoke checks completed."
