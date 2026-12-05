$ErrorActionPreference = 'Stop'
$fixturePath = Join-Path $PSScriptRoot 'prepare-closed-boundary-fixture.cjs'
$fixture = & node $fixturePath
if ($LASTEXITCODE -ne 0 -or -not $fixture) { throw 'Absence PostgreSQL fixture generation failed.' }
$container = 'p6one-absence-canonical-' + [guid]::NewGuid().ToString('N').Substring(0, 10)
$started = $false
try {
    & docker run --pull=never --rm --network none --name $container -e POSTGRES_HOST_AUTH_METHOD=trust -d postgres:17.6 | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'The preloaded PostgreSQL 17.6 image could not start.' }
    $started = $true
    $ready = $false
    for ($attempt = 0; $attempt -lt 20; $attempt++) {
        & docker exec $container pg_isready -h 127.0.0.1 -U postgres | Out-Null
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
        Start-Sleep -Seconds 1
    }
    if (-not $ready) { throw 'PostgreSQL did not become ready.' }
    $fixture | & docker exec -i $container psql -X -qAt -U postgres -v ON_ERROR_STOP=1
    if ($LASTEXITCODE -ne 0) { throw 'The Absence forward and rollback qualification failed.' }
}
finally {
    if ($started) { & docker rm -f $container | Out-Null }
}
