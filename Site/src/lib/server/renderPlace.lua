local ping = _PING_URL
local function report(data)
	game:HttpPost(ping, data, true, "text/plain")
end

local function capture()
	game:GetService("ScriptContext").ScriptsDisabled = true
	local content = game:GetService("ContentProvider")
	content:SetBaseUrl("https://" .. _BASE_URL)
	game:SetPlaceID(_ASSET_ID, false)
	game:Load(_MAP_LOCATION)

	local camera = workspace.CurrentCamera
	if not camera then
		camera = Instance.new("Camera")
		camera.Parent = workspace
		workspace.CurrentCamera = camera
		local spawn
		for _, item in ipairs(workspace:GetChildren()) do
			if item:IsA("SpawnLocation") then
				spawn = item
				break
			end
		end
		local target = spawn and spawn.Position or Vector3.new(0, 0, 0)
		camera.CoordinateFrame = CFrame.new(target + Vector3.new(32, 24, 32), target)
		camera.Focus = CFrame.new(target)
	end

	-- BatchJobEx closes the job when the script yields. Click renders synchronously.
	return game:GetService("ThumbnailGenerator"):Click("PNG", 1280, 720, false, false)
end

report("Rendering")
local ok, image = pcall(capture)
if ok and image then
	report("CompletedPlace\n" .. image)
else
	report("Error")
end
