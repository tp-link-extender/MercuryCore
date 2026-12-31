-- Capture all views from the same appearance, before moving the camera for the headshot.
game:GetService("ScriptContext").ScriptsDisabled = true
game:GetService("HttpService").HttpEnabled = true
game:GetService("ContentProvider"):SetBaseUrl("http://" .. _BASE_URL .. "/")
local insert = game:GetService("InsertService")
insert:SetAssetUrl(_BASE_URL .. "/asset?id=%d")
insert:SetAssetVersionUrl(_BASE_URL .. "/asset?assetversionid=%d")

local function post(data)
	local ok, err
	for attempt = 1, 3 do
		ok, err = pcall(function() game:HttpPost(_PING_URL, data, true, "text/json") end)
		if ok then return end
	end
	error(err)
end

post("Rendering")
local generator = game:GetService("ThumbnailGenerator")
local character, gear, shoulder
local standalone = _RENDER_TYPE == "Item"
if standalone then
	local objects = game:GetObjects(_ASSET_ID)
	assert(#objects > 0, "Missing item")
	for _, object in pairs(objects) do object.Parent = workspace end
else
	local player = game:GetService("Players"):CreateLocalPlayer(0)
	player.CharacterAppearance = _RENDER_TYPE == "Preview" and _ASSET_ID or "http://" .. _BASE_URL .. "/asset/characterfetch/" .. _ASSET_ID
	player:LoadCharacter(false)
	character = assert(player.Character, "Missing character for " .. _RENDER_TYPE .. " render")
	local backpack = player:FindFirstChild("Backpack")
	gear = backpack and backpack:GetChildren()[1]
	shoulder = character.Torso:FindFirstChild("Right Shoulder")
	if gear then
		gear.Parent = character
		if shoulder then shoulder.CurrentAngle = math.rad(90) end
	end
end
local body = generator:Click("PNG", 840, 840, true, standalone)
local ok, scene = pcall(function() return generator:Click("obj", 840, 840, true) end)
if _RENDER_TYPE ~= "Avatar" then
	-- The Orbiter expects a second PNG before an optional scene. Previews never publish a headshot.
	local output = "Completed\n" .. body
	if ok and type(scene) == "string" and #scene <= 12582912 and scene:sub(1, 1) == "{" then
		output = output .. "\n" .. generator:Click("PNG", 16, 16, true) .. "\n" .. scene
	end
	post(output)
	return
end
if gear and shoulder then shoulder.CurrentAngle = 0 end
local target = character.Head.CFrame
local position = target + CFrame.Angles(math.rad(180), math.pi, 0).lookVector.Unit * 2.75
local camera = Instance.new("Camera")
camera.Name = "ThumbnailCamera"
camera.CameraType = Enum.CameraType.Scriptable
camera.CoordinateFrame = CFrame.new(position.p, target.p)
camera.FieldOfView = 52.5
camera.Parent = character
workspace.CurrentCamera = camera
local head = generator:Click("PNG", 300, 300, true)
local output = "Completed\n" .. body .. "\n" .. head
if ok and type(scene) == "string" and #scene <= 12582912 and scene:sub(1, 1) == "{" then
	output = output .. "\n" .. scene
end
post(output)
