# .NET profile
- Build: `dotnet build -v q -clp:ErrorsOnly -nologo`
- Test: `dotnet test --nologo --logger "console;verbosity=minimal"`; one test: `--filter "FullyQualifiedName~Name"`
- Never read: `bin/`, `obj/`, `*.Designer.cs`, `Migrations/*ModelSnapshot.cs`, `packages.lock.json`, `*.g.cs`
- Find symbols with Grep (`class Foo`, `interface IFoo`) before opening files; large `.csproj`/`.sln(x)` → grep `PackageReference`/`Project`.
- EF migrations: read only the newest migration, not the snapshot.
