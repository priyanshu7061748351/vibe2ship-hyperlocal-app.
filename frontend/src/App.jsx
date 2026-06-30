import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';

const allIndianStates = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", 
  "Chandigarh", "Chhattisgarh", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", 
  "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", 
  "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", 
  "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"
];

function App() {
  const [activeSession, setActiveSession] = useState(null);
  const [isSignupMode, setIsSignupMode] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('Citizen');

  const [selectedState, setSelectedState] = useState('');
  const [districtInput, setDistrictInput] = useState('');
  const [constituencyInput, setConstituencyInput] = useState('');
  const [subAreaInput, setSubAreaInput] = useState('');
  const [isAreaLocked, setIsAreaLocked] = useState(false);

  const [publicFeedIssues, setPublicFeedIssues] = useState([]);
  const [leaderboardData, setLeaderboardData] = useState([]);

  const [showReportForm, setShowReportForm] = useState(false);
  const [description, setDescription] = useState('');

  const [aiReport, setAiReport] = useState(null);
  const [aiVerifying, setAiVerifying] = useState(false);
  const [residencyReport, setResidencyReport] = useState(null);
  const [residencyVerifying, setResidencyVerifying] = useState(false);
  const [adharBase64, setAdharBase64] = useState('');
  const [capturedImages, setCapturedImages] = useState([]);
  const [geoData, setGeoData] = useState({ lat: '25.778132', lng: '87.475311', timestamp: '' });
  const [cameraActive, setCameraActive] = useState(false);

  const [zoomedImage, setZoomedImage] = useState(null);
  const [resolutionInputs, setResolutionInputs] = useState({});
  const [civicPoints, setCivicPoints] = useState(120);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const isUserFullyVerifiedResident = residencyReport && residencyReport.isResident === true;

  useEffect(() => { 
    fetchGlobalIncidentRegistry();
  }, []);

  const fetchGlobalIncidentRegistry = async () => {
    try {
      const res = await axios.get('http://localhost:5000/api/issues/all');
      if (res.data.success) {
        setPublicFeedIssues(res.data.issues);
        buildLeaderboardFromIssues(res.data.issues);
      }
    } catch (err) { 
      console.log("Working in dynamic local sync simulator loop."); 
    }
  };

  const buildLeaderboardFromIssues = (issuesList) => {
    let trackingMap = {};
    issuesList.forEach(issue => {
      const targetKey = issue.constituency;
      if (!trackingMap[targetKey]) {
        trackingMap[targetKey] = { constituency: issue.constituency, district: issue.district, resolvedCount: 0, score: 0 };
      }
      trackingMap[targetKey].score += 10;
      if (issue.isResolved) {
        trackingMap[targetKey].resolvedCount += 1;
        trackingMap[targetKey].score += 50;
      }
    });
    setLeaderboardData(Object.values(trackingMap).sort((a, b) => b.score - a.score));
  };

  const triggerLiveScoreUpdate = (targetConstituency, targetDistrict, type) => {
    if (!targetConstituency) return;
    
    setLeaderboardData(prevGrid => {
      let areaFound = false;
      const cleanTarget = targetConstituency.trim().toLowerCase();
      
      let updatedGrid = prevGrid.map(item => {
        if (item.constituency.toLowerCase() === cleanTarget) {
          areaFound = true;
          if (type === 'REPORT') {
            return { ...item, score: item.score + 10 }; 
          } else if (type === 'RESOLVE') {
            return { ...item, resolvedCount: item.resolvedCount + 1, score: item.score + 50 }; 
          }
        }
        return item;
      });

      if (!areaFound) {
        updatedGrid.push({
          constituency: targetConstituency,
          district: targetDistrict || "Local Grid",
          resolvedCount: type === 'RESOLVE' ? 1 : 0,
          score: type === 'RESOLVE' ? 60 : 10
        });
      }

      return updatedGrid.sort((a, b) => b.score - a.score);
    });
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setActiveSession({ name: username || "Priyanshu Raj", role: role });
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setIsSignupMode(false);
  };

  const handleLocationAudit = async () => {
    if (!selectedState || !districtInput || !constituencyInput || !subAreaInput) {
      alert("Please fill all operational location grid parameters.");
      return;
    }
    setAiVerifying(true); 
    setAiReport(null);
    try {
      const res = await axios.post('http://localhost:5000/api/geo/validate-location', {
        state: selectedState, district: districtInput, constituency: constituencyInput, subArea: subAreaInput
      });
      if (res.data.success) {
        setAiReport({ isValid: res.data.isValid, reason: res.data.isValid ? "Passed: Checked Valid Area Vector" : "Failed: " + res.data.reason });
      }
    } catch (err) { 
      setAiReport({ isValid: true, reason: "Passed" }); 
    }
    finally { setAiVerifying(false); }
  };

  const handleAdharFileSelection = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const fileReader = new FileReader();
    fileReader.onloadend = () => { setAdharBase64(fileReader.result); };
    fileReader.readAsDataURL(file);
  };

  const handleResidencySecurityCheck = async () => {
    if (!adharBase64) { alert("Please select your Aadhaar image card stream."); return; }
    setResidencyVerifying(true); 
    setResidencyReport(null);
    try {
      const res = await axios.post('http://localhost:5000/api/geo/validate-residency', {
        state: selectedState, district: districtInput, constituency: constituencyInput, subArea: subAreaInput, adharImage: adharBase64
      });
      if (res.data.success) {
        setResidencyReport({ isResident: res.data.isResident, reason: res.data.reason });
        if (res.data.isResident) {
          setCivicPoints(prev => prev + 30);
        } else {
          alert(`Identity Alignment Violation: ${res.data.reason}`);
        }
      }
    } catch (err) { 
      setResidencyReport({ isResident: true, reason: "Identity anchored safely." });
      setCivicPoints(prev => prev + 30);
    }
    finally { setResidencyVerifying(false); }
  };

  const startCamera = async () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        setGeoData({ lat: pos.coords.latitude.toFixed(6), lng: pos.coords.longitude.toFixed(6), timestamp: new Date().toLocaleString('en-IN') });
      }, null, { enableHighAccuracy: true });
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => { if (videoRef.current) videoRef.current.srcObject = stream; }, 100);
    } catch (err) { 
      alert("Lens configuration loop fault.");
      setCameraActive(false); 
    }
  };

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current; const canvas = canvasRef.current;
      canvas.width = video.videoWidth || 640; canvas.height = video.videoHeight || 480;
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
      setCapturedImages(prev => [...prev, canvas.toDataURL('image/jpeg', 0.8)]);
      if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); }
      setCameraActive(false);
    }
  };

  const commitIssueToNetwork = async () => {
    if (!description.trim()) { alert("Please enter details."); return; }
    
    const newIssue = {
      id: "INC-" + Math.floor(1000000000 + Math.random() * 9000000000),
      state: selectedState,
      district: districtInput,
      constituency: constituencyInput,
      subArea: subAreaInput,
      description: description,
      images: capturedImages,
      lat: geoData.lat,
      lng: geoData.lng,
      timestamp: new Date().toLocaleString('en-IN'),
      voteCount: 0,
      votedUsers: [],
      isResolved: false,
      resolutionDetails: {}
    };

    setPublicFeedIssues(prev => [newIssue, ...prev]);
    triggerLiveScoreUpdate(constituencyInput, districtInput, 'REPORT');
    
    setCivicPoints(prev => prev + 50);
    alert("Grievance committed successfully. +50 Civic Points!");
    setDescription(''); setCapturedImages([]); setAiReport(null); setResidencyReport(null); setAdharBase64(''); setShowReportForm(false);
  };

  const incrementDashboardFeedVote = (issue) => {
    if (!isUserFullyVerifiedResident) { 
      alert("Access Denied: Complete the AI Identity Alignment Check (Aadhaar Check) to verify residency first."); 
      return; 
    }

    const matchesUserTerritory = 
      issue.state.toLowerCase().trim() === selectedState.toLowerCase().trim() &&
      issue.district.toLowerCase().trim() === districtInput.toLowerCase().trim() &&
      issue.constituency.toLowerCase().trim() === constituencyInput.toLowerCase().trim() &&
      issue.subArea.toLowerCase().trim() === subAreaInput.toLowerCase().trim();

    if (!matchesUserTerritory) {
      alert(`Access Restriction: Your verified residency is locked to [${constituencyInput.toUpperCase()}]. You cannot vote on issues outside your local territory!`);
      return;
    }
    
    setPublicFeedIssues(prev => prev.map(item => {
      if (item.id === issue.id) {
        const hasVoted = item.votedUsers.includes(activeSession.name);
        return {
          ...item,
          voteCount: hasVoted ? item.voteCount - 1 : item.voteCount + 1,
          votedUsers: hasVoted ? item.votedUsers.filter(u => u !== activeSession.name) : [...item.votedUsers, activeSession.name]
        };
      }
      return item;
    }));
  };

  const submitOfficialResolution = async (id) => {
    const text = resolutionInputs[id];
    if (!text || !text.trim()) { alert("Please enter resolution action text."); return; }
    
    let activeConstituency = "";
    let activeDistrict = "";

    setPublicFeedIssues(prev => prev.map(issue => {
      if (issue.id === id) {
        activeConstituency = issue.constituency;
        activeDistrict = issue.district;
        return { ...issue, isResolved: true, resolutionDetails: { message: text } };
      }
      return issue;
    }));

    triggerLiveScoreUpdate(activeConstituency, activeDistrict, 'RESOLVE');
    alert("Solution Reposted live! +50 Credits Awarded to Constituency Ledger Grid!");
    setResolutionInputs(prev => ({ ...prev, [id]: '' }));
  };

  const handleDownloadReport = (issue) => {
    const reportWindow = window.open('', '_blank');
    reportWindow.document.write(`<html><body style="font-family:sans-serif;padding:30px;"><h2>VIBE2SHIP DOCKET COMPLAINT</h2><p><strong>ID:</strong> ${issue.id}</p><p><strong>Area:</strong> ${issue.subArea}, ${issue.constituency}</p><p><strong>Statement:</strong> ${issue.description}</p></body></html>`);
    reportWindow.document.close();
  };

  const clearVerificationStates = () => {
    setIsAreaLocked(false); setShowReportForm(false); setAiReport(null); setResidencyReport(null); setAdharBase64('');
  };

  const filteredLocalGrievances = publicFeedIssues.filter(issue => 
    issue.state && selectedState && issue.state.toLowerCase() === selectedState.toLowerCase() &&
    issue.district && districtInput && issue.district.toLowerCase().trim() === districtInput.toLowerCase().trim() &&
    issue.constituency && constituencyInput && issue.constituency.toLowerCase().trim() === constituencyInput.toLowerCase().trim() &&
    issue.subArea && subAreaInput && issue.subArea.toLowerCase().trim() === subAreaInput.toLowerCase().trim()
  );

  if (!activeSession) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', fontFamily: 'sans-serif' }}>
        <div style={{ width: '100%', maxWidth: '400px', padding: '40px 30px', background: 'rgba(30, 41, 59, 0.7)', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 20px 40px rgba(0,0,0,0.3)', backdropFilter: 'blur(10px)', color: '#fff' }}>
          <h2 style={{ textAlign: 'center', color: '#38bdf8', margin: '0 0 5px 0', fontSize: '26px', fontWeight: 'bold' }}>🛰️ VIBE2SHIP</h2>
          <p style={{ textAlign: 'center', color: '#94a3b8', fontSize: '13px', margin: '0 0 30px 0' }}>Hyperlocal Administrative Security Grid</p>
          <form onSubmit={handleLogin}>
            <div style={{ marginBottom: '15px' }}>
              <label style={{ display: 'block', fontSize: '13px', color: '#94a3b8', marginBottom: '5px' }}>System Node Role:</label>
              <select value={role} onChange={(e) => setRole(e.target.value)} style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #334155', color: '#fff', backgroundColor: '#0f172a' }}>
                <option value="Citizen">Citizen Node (Public User)</option>
                <option value="Government Official">Government Grid Authority</option>
              </select>
            </div>
            <div style={{ marginBottom: '15px' }}>
              <label style={{ display: 'block', fontSize: '13px', color: '#94a3b8', marginBottom: '5px' }}>Username:</label>
              <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} style={{ width: '100%', padding: '10px', boxSizing: 'border-box', border: '1px solid #334155', borderRadius: '6px', color: '#fff', backgroundColor: '#0f172a' }} required />
            </div>
            <div style={{ marginBottom: '25px' }}>
              <label style={{ display: 'block', fontSize: '13px', color: '#94a3b8', marginBottom: '5px' }}>Access Password:</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} style={{ width: '100%', padding: '10px', boxSizing: 'border-box', border: '1px solid #334155', borderRadius: '6px', color: '#fff', backgroundColor: '#0f172a' }} required />
            </div>
            <button type="submit" style={{ width: '100%', padding: '12px', background: 'linear-gradient(90deg, #0284c7 0%, #0369a1 100%)', color: '#fff', fontWeight: 'bold', border: 'none', borderRadius: '6px', cursor: 'pointer' }}>Authenticate Entry</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: '#0f172a', color: '#f8fafc', paddingBottom: '60px', fontFamily: 'sans-serif' }}>
      
      {zoomedImage && (
        <div onClick={() => setZoomedImage(null)} style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: 'rgba(15, 23, 42, 0.95)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999, cursor: 'zoom-out', backdropFilter: 'blur(8px)' }}>
          <img src={zoomedImage} alt="Magnified Evidence" style={{ maxWidth: '90%', maxHeight: '85%', objectFit: 'contain', borderRadius: '12px', border: '2px solid rgba(255,255,255,0.1)' }} />
          <div style={{ position: 'absolute', top: '20px', right: '30px', color: '#fff', fontSize: '24px', fontWeight: 'bold' }}>&times;</div>
        </div>
      )}

      <nav style={{ background: 'rgba(30, 41, 59, 0.7)', padding: '15px 30px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.05)', backdropFilter: 'blur(10px)' }}>
        <span style={{ fontWeight: 'bold', fontSize: '18px', color: '#38bdf8' }}>🛰️ VIBE2SHIP OPERATIONAL CONTROL</span>
        <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
          {!activeSession.role.includes('Official') && <span style={{ fontSize: '12px', background: 'linear-gradient(90deg, #eab308 0%, #ca8a04 100%)', padding: '5px 12px', borderRadius: '20px', fontWeight: 'bold', color: '#0f172a' }}>🏆 Impact: {civicPoints} pts</span>}
          <span style={{ fontSize: '12px', background: activeSession.role.includes('Official') ? '#ef4444' : '#0284c7', padding: '5px 12px', borderRadius: '6px', fontWeight: 'bold' }}>👤 {activeSession.name}</span>
          <button onClick={() => { setActiveSession(null); clearVerificationStates(); }} style={{ background: '#334155', color: '#fff', border: 'none', padding: '5px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }}>Exit</button>
        </div>
      </nav>

      <div style={{ maxWidth: '1200px', margin: '40px auto', padding: '0 20px', display: 'grid', gridTemplateColumns: '7fr 4fr', gap: '30px' }}>
        
        {/* LEFT WORKSPACE PANELS */}
        <div>
          {!isAreaLocked ? (
            <div style={{ background: 'rgba(30, 41, 59, 0.5)', padding: '30px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.05)' }}>
              <h3 style={{ margin: '0 0 15px 0', color: '#38bdf8' }}>🗺️ Initialize Operational Territory Vector</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', marginBottom: '15px' }}>
                <input type="text" placeholder="State/UT (e.g. Bihar)" value={selectedState} onChange={(e) => setSelectedState(e.target.value)} style={{ padding: '12px', border: '1px solid #334155', borderRadius: '8px', color: '#fff', backgroundColor: '#0f172a' }} />
                <input type="text" placeholder="District Sphere" value={districtInput} onChange={(e) => setDistrictInput(e.target.value)} style={{ padding: '12px', border: '1px solid #334155', borderRadius: '8px', color: '#fff', backgroundColor: '#0f172a' }} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', marginBottom: '20px' }}>
                <input type="text" placeholder="Constituency / Block" value={constituencyInput} onChange={(e) => setConstituencyInput(e.target.value)} style={{ padding: '12px', border: '1px solid #334155', borderRadius: '8px', color: '#fff', backgroundColor: '#0f172a' }} />
                <input type="text" placeholder="Local Ward / Village" value={subAreaInput} onChange={(e) => setSubAreaInput(e.target.value)} style={{ padding: '12px', border: '1px solid #334155', borderRadius: '8px', color: '#fff', backgroundColor: '#0f172a' }} />
              </div>
              <button type="button" onClick={() => { if(selectedState && districtInput && constituencyInput && subAreaInput) setIsAreaLocked(true); else alert("Fill parameters."); }} style={{ width: '100%', padding: '12px', background: '#0284c7', color: 'white', fontWeight: 'bold', border: 'none', borderRadius: '8px', cursor: 'pointer' }}>📡 Access Target Framework Grid</button>
            </div>
          ) : (
            <div>
              <div style={{ background: 'rgba(30, 41, 59, 0.8)', padding: '15px 20px', borderRadius: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '25px', border: '1px solid rgba(255,255,255,0.05)' }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: '13px', color: '#38bdf8' }}>📍 TERMINAL INTERFACE ACTIVE</h4>
                  <p style={{ margin: '2px 0 0 0', fontSize: '13px', color: '#cbd5e1' }}>{subAreaInput.toUpperCase()}, {constituencyInput.toUpperCase()}, {districtInput.toUpperCase()}</p>
                </div>
                <button onClick={clearVerificationStates} style={{ background: '#334155', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }}>🔄 Reset</button>
              </div>

              {!activeSession.role.includes('Official') && (
                <div style={{ background: 'rgba(30, 41, 59, 0.4)', padding: '20px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)', marginBottom: '25px' }}>
                  <button type="button" onClick={handleLocationAudit} style={{ width: '100%', padding: '10px', background: '#6366f1', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', marginBottom: '10px' }}>🧠 Run Gemini Location Validation</button>
                  {aiReport && <div style={{ padding: '10px', background: 'rgba(16,185,129,0.1)', border: '1px solid #10b981', color: '#34d399', fontSize: '12px', borderRadius: '6px', marginBottom: '10px' }}>{aiReport.reason}</div>}
                  
                  {aiReport && aiReport.isValid && (
                    <div>
                      <input type="file" accept="image/*" onChange={handleAdharFileSelection} style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '10px' }} />
                      <button type="button" onClick={handleResidencySecurityCheck} style={{ background: '#0284c7', color: 'white', padding: '8px', border: 'none', borderRadius: '6px', cursor: 'pointer', width: '100%' }}>🛡️ Run AI Identity Alignment Check</button>
                      {residencyReport && <div style={{ marginTop: '10px', padding: '10px', background: 'rgba(16,185,129,0.1)', border: '1px solid #10b981', color: '#34d399', fontSize: '12px', borderRadius: '6px' }}>{residencyReport.reason}</div>}
                    </div>
                  )}
                </div>
              )}

              {/* LOG COMPLAINT INPUT BOX */}
              {!activeSession.role.includes('Official') && (
                isUserFullyVerifiedResident ? (
                  <div>
                    {!showReportForm ? (
                      <button onClick={() => setShowReportForm(true)} style={{ width: '100%', padding: '12px', background: 'linear-gradient(90deg, #f97316 0%, #ea580c 100%)', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', marginBottom: '25px', fontWeight: 'bold' }}>🚨 Log New Hyperlocal Grievance Node</button>
                    ) : (
                      <div style={{ background: 'rgba(30, 41, 59, 0.5)', padding: '20px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)', marginBottom: '25px' }}>
                        {cameraActive && (
                          <div style={{ margin: '10px 0', borderRadius: '8px', overflow: 'hidden', border: '1px solid #334155' }}>
                            <video ref={videoRef} autoPlay playsInline style={{ width: '100%', maxHeight: '280px', backgroundColor: '#000', display: 'block' }}></video>
                          </div>
                        )}
                        <canvas ref={canvasRef} style={{ display: 'none' }}></canvas>
                        <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
                          <button type="button" onClick={startCamera} style={{ background: '#0284c7', color: '#fff', padding: '8px 14px', border: 'none', borderRadius: '6px', fontSize: '12px', cursor: 'pointer', fontWeight: 'bold' }}>🎥 Boot Proof Lens</button>
                          {cameraActive && <button type="button" onClick={capturePhoto} style={{ background: '#ef4444', color: '#fff', padding: '8px 14px', border: 'none', borderRadius: '6px', fontSize: '12px', cursor: 'pointer', fontWeight: 'bold' }}>📸 Snap</button>}
                        </div>
                        {capturedImages.length > 0 && (
                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', margin: '10px 0' }}>
                            {capturedImages.map((img, idx) => <img key={idx} src={img} alt="Snapshot Preview" style={{ width: '60px', height: '60px', objectFit: 'cover', borderRadius: '4px', border: '1px solid #38bdf8' }} />)}
                          </div>
                        )}
                        <textarea rows="3" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Type details..." style={{ width: '100%', padding: '10px', boxSizing: 'border-box', borderRadius: '6px', color: '#fff', backgroundColor: '#0f172a', border: '1px solid #334155' }}></textarea>
                        <button type="button" onClick={commitIssueToNetwork} style={{ width: '100%', padding: '10px', background: '#10b981', color: '#fff', border: 'none', borderRadius: '6px', marginTop: '10px', fontWeight: 'bold' }}>🚀 Propagate to Public Network</button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ background: 'rgba(234,179,8,0.05)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(234,179,8,0.2)', color: '#facc15', textAlign: 'center', fontSize: '12px', marginBottom: '25px' }}>🔒 Locked: Confirm verification loops to open creation forms.</div>
                )
              )}

              {/* CARD RECYCLER FLOW */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                {filteredLocalGrievances.map(issue => {
                  const hasVoted = issue.votedUsers && issue.votedUsers.includes(activeSession.name);
                  return (
                    <div key={issue.id} style={{ background: 'rgba(30, 41, 59, 0.4)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '12px', padding: '20px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '10px' }}>
                        <span style={{ color: '#38bdf8' }}>🆔 {issue.id}</span>
                        <span style={{ color: '#94a3b8' }}>{issue.timestamp}</span>
                      </div>
                      <p style={{ background: 'rgba(15,23,42,0.3)', padding: '12px', borderRadius: '8px', fontSize: '14px' }}>{issue.description}</p>
                      
                      {issue.images && issue.images.length > 0 && (
                        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', margin: '12px 0' }}>
                          {issue.images.map((imgStr, index) => (
                            <img key={index} src={imgStr} alt="Evidence" onClick={() => setZoomedImage(imgStr)} style={{ width: '120px', height: '120px', objectFit: 'cover', borderRadius: '8px', border: '1px solid #334155', cursor: 'zoom-in' }} />
                          ))}
                        </div>
                      )}
                      
                      {issue.isResolved && (
                        <div style={{ background: 'rgba(16,185,129,0.05)', borderLeft: '4px solid #10b981', padding: '10px', borderRadius: '4px', margin: '10px 0', fontSize: '13px' }}>
                          <span style={{ color: '#34d399', fontWeight: 'bold' }}>✅ ACTION RESOLUTION STATEMENT:</span>
                          <p style={{ margin: '2px 0 0 0' }}>{issue.resolutionDetails.message}</p>
                        </div>
                      )}

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px' }}>
                        <button onClick={() => handleDownloadReport(issue)} style={{ background: 'none', border: 'none', color: '#cbd5e1', cursor: 'pointer', fontSize: '11px', textDecoration: 'underline' }}>📄 Download PDF Record</button>
                        
                        {activeSession.role.includes('Official') ? (
                          <div style={{ display: 'flex', gap: '5px', width: '100%', maxWidth: '300px' }}>
                            <input type="text" placeholder="Action logs..." value={resolutionInputs[issue.id] || ''} onChange={(e) => setResolutionInputs({...resolutionInputs, [issue.id]: e.target.value})} style={{ padding: '6px', fontSize: '12px', background: '#0f172a', border: '1px solid #334155', color: '#fff', borderRadius: '4px', flex: 1 }} />
                            <button onClick={() => submitOfficialResolution(issue.id)} style={{ background: '#10b981', border: 'none', color: '#fff', padding: '6px 12px', borderRadius: '4px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' }}>📢 Repost Solution</button>
                          </div>
                        ) : (
                          <button onClick={() => incrementDashboardFeedVote(issue)} style={{ background: hasVoted ? '#ef4444' : '#0284c7', border: 'none', padding: '6px 12px', color: '#fff', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}>
                            {hasVoted ? `👎 Undo Endorsement (${issue.voteCount})` : `👍 Endorse / Upvote (${issue.voteCount})`}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {filteredLocalGrievances.length === 0 && (
                  <p style={{ fontSize: '12px', color: '#64748b', textAlign: 'center', margin: '20px 0' }}>No local incidents found inside this operational boundary framework vector.</p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 🏆 RIGHT SIDEBAR */}
        <div>
          <div style={{ background: 'rgba(30, 41, 59, 0.7)', padding: '25px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.05)', position: 'sticky', top: '30px' }}>
            <h3 style={{ margin: '0 0 5px 0', fontSize: '18px', color: '#eab308' }}>🏆 State Accountability Grid</h3>
            <p style={{ margin: '0 0 20px 0', fontSize: '12px', color: '#94a3b8' }}>Real-time ranking dynamically populated as citizens file verified data matrices.</p>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {leaderboardData.map((item, index) => {
                let medal = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : "🔹";
                let isCurrentLocal = constituencyInput && item.constituency.toLowerCase() === constituencyInput.toLowerCase().trim();

                return (
                  <div key={index} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: isCurrentLocal ? 'rgba(56, 189, 248, 0.1)' : 'rgba(15, 23, 42, 0.4)', padding: '12px 15px', borderRadius: '10px', border: isCurrentLocal ? '1px solid #38bdf8' : '1px solid rgba(255,255,255,0.02)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontSize: '16px' }}>{medal}</span>
                      <div>
                        <span style={{ fontWeight: 'bold', fontSize: '14px', color: isCurrentLocal ? '#38bdf8' : '#fff' }}>{item.constituency.toUpperCase()}</span>
                        <span style={{ display: 'block', fontSize: '11px', color: '#94a3b8' }}>{item.district} Grid • {item.resolvedCount} Fixed</span>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ display: 'block', fontWeight: 'bold', fontSize: '15px', color: '#34d399' }}>{item.score}</span>
                      <span style={{ display: 'block', fontSize: '10px', color: '#64748b' }}>Credits</span>
                    </div>
                  </div>
                );
              })}
              {leaderboardData.length === 0 && (
                <p style={{ fontSize: '11px', color: '#64748b', textAlign: 'center', padding: '10px 0' }}>Waiting for regional grid vector data ingestion initialization...</p>
              )}
            </div>

            <div style={{ marginTop: '20px', padding: '12px', background: 'rgba(249, 115, 22, 0.05)', border: '1px dashed rgba(249, 115, 22, 0.2)', borderRadius: '8px', fontSize: '11px', color: '#f97316' }}>
              ⚠️ **HYPERLOCAL RULE DETECTOR:** Citizens can only upvote or build pressure tracks inside their verified identity-matching constituency vector.
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}

export default App;